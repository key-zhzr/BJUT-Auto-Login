//! School WebVPN transport and interactive CAS/SMS login. Sessions/execution
//! values remain in memory; no HAR cookies or tokens are replayed.
use super::*;

pub(crate) const ORIGIN: &str = "https://webvpn.bjut.edu.cn";
pub(crate) const HOST: &str = "webvpn.bjut.edu.cn";
const CAS_HOST: &str = "cas.bjut.edu.cn";
const CAS_SERVICE: &str = "https://webvpn.bjut.edu.cn/login?cas_login=true";
const SESSION_MAX_AGE: Duration = Duration::from_secs(8 * 3600);
pub(crate) const BILLING_PREFIX: &str =
    "/https/77726476706e69737468656265737421faf152992b362652741d9de29d51367b6c5c";
const CAS_PREFIX: &str = "/https/77726476706e69737468656265737421f3f652d2253a7d44300d8db9d6562d";
const PORTAL_PREFIX: &str =
    "/https/77726476706e69737468656265737421e7f2438a373e2652741d9de29d51367b1d41";

#[derive(Clone)]
pub(crate) struct Session {
    pub(crate) id: String,
    visitor: String,
    pub(crate) client: Client,
    pub(crate) cookies: CookieJar,
}
struct Pending {
    session: Session,
    account: String,
    action: Url,
    execution: String,
    id: String,
    expires: Instant,
    last_send: Option<Instant>,
    last_submit: Option<Instant>,
    captcha: Option<CasCaptcha>,
}
struct ChallengeProgress {
    id: String,
    expires: Instant,
    last_send: Option<Instant>,
    last_submit: Option<Instant>,
    resend: bool,
}
#[derive(Default)]
pub(crate) struct Manager {
    credential_stamp: Option<[u8; 32]>,
    ready: Option<(String, Session, Instant)>,
    pending: Option<Pending>,
}
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LoginStatus {
    stage: &'static str,
    challenge_id: Option<String>,
    message: String,
}

impl Manager {
    pub(crate) fn bind_credentials(&mut self, stamp: [u8; 32]) {
        if self.credential_stamp != Some(stamp) {
            self.clear();
            self.credential_stamp = Some(stamp);
        }
    }
    pub(crate) fn clear(&mut self) {
        self.ready = None;
        self.pending = None;
    }
    pub(crate) fn session(&self, account: &str) -> Result<Session, String> {
        self.ready
            .as_ref()
            .filter(|(user, _, time)| user == account && time.elapsed() < SESSION_MAX_AGE)
            .map(|(_, session, _)| session.clone())
            .ok_or_else(|| "请先完成校外 WebVPN 登录".into())
    }
    pub(crate) fn cancel(&mut self, id: &str) {
        if self
            .pending
            .as_ref()
            .is_some_and(|pending| pending.id == id)
        {
            self.pending = None;
        }
    }
    pub(crate) async fn begin(
        &mut self,
        account: &str,
        password: &str,
        captcha: Option<&crate::captcha::Handler>,
    ) -> Result<LoginStatus, String> {
        self.begin_native(account, password, captcha).await
    }

    async fn begin_native(
        &mut self,
        account: &str,
        password: &str,
        captcha: Option<&crate::captcha::Handler>,
    ) -> Result<LoginStatus, String> {
        self.pending = None;
        if let Some((user, mut session, established)) =
            self.ready.take_if(|(user, _, _)| user == account)
        {
            if established.elapsed() < SESSION_MAX_AGE
                && verified_account(&mut session, account).await?
            {
                self.ready = Some((user, session, established));
                return Ok(ready_status());
            }
        }
        let mut session = Session {
            id: challenge_id(),
            visitor: challenge_id(),
            client: Client::builder()
                .no_proxy()
                .redirect(reqwest::redirect::Policy::none())
                .connect_timeout(Duration::from_secs(8))
                .timeout(Duration::from_secs(20))
                .user_agent(BILLING_USER_AGENT)
                .use_rustls_tls()
                .build()
                .map_err(|_| "无法准备校外连接")?,
            cookies: CookieJar::default(),
        };
        // Mark the fresh WebVPN visitor as fingerprinted, then sign in on the
        // CAS origin directly: the proxied CAS page is the one that asks for an
        // image captcha and locks the account after failed attempts.
        warm_visitor(&mut session).await?;
        let (url, html) = get(&mut session, cas_login_url()).await?;
        if !is_cas_login(&url) {
            if verified_account(&mut session, account).await? {
                return Ok(self.accept(account, session));
            }
            return Err("校外登录未进入学校统一认证页面".into());
        }
        if execution_form_present(&html, "formToken") {
            return self
                .finish_or_challenge(account, session, url, html, None)
                .await;
        }
        let mut fields = vec![
            ("username", account.to_string()),
            ("password", password.to_string()),
            (
                "submit",
                input_value(&html, "submit").unwrap_or_else(|| "登录".into()),
            ),
            ("type", "username_password".into()),
            ("execution", execution(&html, "loginForm")?),
            ("_eventId", "submit".into()),
        ];
        if let Some(spec) = cas_captcha(&html, &url)? {
            fields.extend(answer_captcha(&mut session, &url, &spec, captcha).await?);
        }
        let (url, html) = post(&mut session, url, &fields).await?;
        self.finish_or_challenge(account, session, url, html, None)
            .await
    }
    pub(crate) async fn verify(
        &mut self,
        id: &str,
        token: &str,
        resend: bool,
        captcha: Option<&crate::captcha::Handler>,
    ) -> Result<LoginStatus, String> {
        self.verify_native(id, token, resend, captcha).await
    }

    async fn verify_native(
        &mut self,
        id: &str,
        token: &str,
        resend: bool,
        captcha: Option<&crate::captcha::Handler>,
    ) -> Result<LoginStatus, String> {
        let pending = self
            .pending
            .as_mut()
            .filter(|pending| pending.id == id && Instant::now() < pending.expires)
            .ok_or("验证已过期，请重新登录 WebVPN")?;
        if resend {
            if pending
                .last_send
                .is_some_and(|time| time.elapsed() < Duration::from_secs(60))
            {
                return Err("请稍后再发送验证码".into());
            }
            pending.last_send = Some(Instant::now());
        } else {
            if token.len() != 6 || !token.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err("请输入 6 位短信验证码".into());
            }
            if pending
                .last_submit
                .is_some_and(|time| time.elapsed() < Duration::from_secs(3))
            {
                return Err("请稍后再提交验证码".into());
            }
            pending.last_submit = Some(Instant::now());
        }
        let mut fields = vec![
            ("execution", pending.execution.clone()),
            (
                "_eventId",
                if resend { "sendToken" } else { "submitToken" }.into(),
            ),
            ("token", if resend { String::new() } else { token.into() }),
        ];
        if let Some(spec) = &pending.captcha {
            fields.extend(
                answer_captcha(&mut pending.session, &pending.action, spec, captcha).await?,
            );
        }
        let (url, html) = post(&mut pending.session, pending.action.clone(), &fields).await?;
        let pending = self.pending.take().ok_or("验证已取消")?;
        self.finish_or_challenge(
            &pending.account,
            pending.session,
            url,
            html,
            Some(ChallengeProgress {
                id: pending.id,
                expires: pending.expires,
                last_send: pending.last_send,
                last_submit: pending.last_submit,
                resend,
            }),
        )
        .await
    }

    fn accept(&mut self, account: &str, mut session: Session) -> LoginStatus {
        self.pending = None;
        session.id = challenge_id();
        self.ready = Some((account.into(), session, Instant::now()));
        ready_status()
    }
    async fn finish_or_challenge(
        &mut self,
        account: &str,
        mut session: Session,
        url: Url,
        html: String,
        previous: Option<ChallengeProgress>,
    ) -> Result<LoginStatus, String> {
        if is_cas_login(&url) && execution_form_present(&html, "formToken") {
            let execution = execution(&html, "formToken")?;
            let captcha = cas_captcha(&html, &url)?;
            let progress = previous.unwrap_or_else(|| ChallengeProgress {
                id: challenge_id(),
                expires: Instant::now() + Duration::from_secs(5 * 60),
                last_send: None,
                last_submit: None,
                resend: false,
            });
            let message = if progress.last_submit.is_some() && !progress.resend {
                "验证码未通过，请检查后重试"
            } else if progress.resend {
                "验证码已请求，请查看短信"
            } else {
                "请完成学校要求的短信验证"
            };
            self.pending = Some(Pending {
                session,
                account: account.into(),
                action: url,
                execution,
                id: progress.id.clone(),
                expires: progress.expires,
                last_send: progress.last_send,
                last_submit: progress.last_submit,
                captcha,
            });
            return Ok(LoginStatus {
                stage: "sms",
                challenge_id: Some(progress.id),
                message: message.into(),
            });
        }
        if is_cas_login(&url) && execution_form_present(&html, "loginForm") {
            return Err("统一认证登录未通过，请核对账号、密码或验证码后重试".into());
        }
        if verified_account(&mut session, account).await? {
            return Ok(self.accept(account, session));
        }
        Err("WebVPN 登录未通过，请核对统一认证账号和密码".into())
    }
}

fn ready_status() -> LoginStatus {
    LoginStatus {
        stage: "ready",
        challenge_id: None,
        message: "校外连接已就绪".into(),
    }
}

struct CasCaptcha {
    url: Url,
    id: Option<String>,
}

fn execution_form_present(html: &str, id: &str) -> bool {
    tags(html, "form")
        .iter()
        .any(|tag| attribute(tag, "id").as_deref() == Some(id))
}

fn cas_captcha(html: &str, page: &Url) -> Result<Option<CasCaptcha>, String> {
    // CAS creates the input/image dynamically. Its source contains literal
    // '<img src="\' + captchaUrl() + \'">' inside a script, not an image URL.
    // Read only the server's small config object, never execute page scripts.
    let configured_id = captcha_config_id(html)?;
    let markup = captcha_markup(html);
    if configured_id.is_none() && !input_named(&markup, "captcha") {
        return Ok(None);
    }
    // Only send captchaId as a form field if the form actually contains one.
    // config.captcha.id is used to fetch the image; normal CAS submits only
    // captcha + execution with the credentials/SMS form.
    let id = input_value(&markup, "captchaId").filter(|id| valid_captcha_id(id));
    let captcha_url = if page.host_str() == Some(CAS_HOST) {
        page.join("/captcha").unwrap()
    } else {
        Url::parse(&format!("{ORIGIN}{CAS_PREFIX}/captcha")).unwrap()
    };
    let mut url = if let Some(image_id) = configured_id.as_ref().or(id.as_ref()) {
        let mut url = captcha_url.clone();
        url.query_pairs_mut().append_pair("captchaId", image_id);
        url
    } else {
        let source = tags(&markup, "img")
            .iter()
            .filter_map(|tag| attribute(tag, "src"))
            .find(|src| src.contains("captcha"))
            .ok_or("统一认证页面缺少验证码图片")?;
        page.join(&source).map_err(|_| "验证码图片地址无效")?
    };
    if !trusted_https(&url)
        || url.fragment().is_some()
        || !matches!(url.host_str(), Some(HOST | CAS_HOST))
    {
        return Err("验证码图片地址不受信任".into());
    }
    // The WebVPN proxy occasionally returns an unrewritten CAS image path.
    if captcha_url.host_str() == Some(HOST) && url.path() == "/captcha" {
        let _ = url.set_host(Some(HOST));
        url.set_path(captcha_url.path());
    }
    if url.host_str() != captcha_url.host_str() || url.path() != captcha_url.path() {
        return Err("验证码图片路径不受支持".into());
    }
    Ok(Some(CasCaptcha { url, id }))
}

fn valid_captcha_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 512
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte))
}

fn captcha_config_id(html: &str) -> Result<Option<String>, String> {
    for (_, script) in tag_blocks(html, "script") {
        for (offset, _) in script.match_indices("config.captcha") {
            let tail = script[offset + "config.captcha".len()..].trim_start();
            let Some(tail) = tail.strip_prefix('=').map(str::trim_start) else {
                continue;
            };
            let Some(tail) = tail.strip_prefix('{') else {
                continue;
            };
            let object = tail
                .split_once('}')
                .map(|(object, _)| object)
                .filter(|object| object.len() <= 2048)
                .ok_or("统一认证验证码配置格式发生变化")?;
            let literal = |key| -> Option<String> {
                let mut values = object.split(',').filter_map(|property| {
                    let (name, value) = property.split_once(':')?;
                    if name.trim().trim_matches(['\'', '"']) != key {
                        return None;
                    }
                    let value = value.trim();
                    let quote = value.as_bytes().first().copied()?;
                    if !matches!(quote, b'\'' | b'"')
                        || value.len() < 2
                        || value.as_bytes().last() != Some(&quote)
                    {
                        return None;
                    }
                    let value = &value[1..value.len() - 1];
                    (!value.contains(['\\', '\'', '"'])).then(|| value.to_string())
                });
                let value = values.next()?;
                values.next().is_none().then_some(value)
            };
            if literal("type").as_deref() != Some("image") {
                return Err("学校要求的验证类型暂不支持".into());
            }
            return literal("id")
                .filter(|id| valid_captcha_id(id))
                .map(Some)
                .ok_or_else(|| "统一认证页面缺少有效验证码标识".into());
        }
    }
    Ok(None)
}

fn captcha_markup(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let mut result = String::new();
    let mut cursor = 0;
    while let Some((start, end_marker)) = [
        ("<script", "</script"),
        ("<style", "</style"),
        ("<!--", "-->"),
    ]
    .into_iter()
    .filter_map(|(start, end)| {
        lower[cursor..]
            .find(start)
            .map(|offset| (cursor + offset, end))
    })
    .min_by_key(|(start, _)| *start)
    {
        result.push_str(&html[cursor..start]);
        let Some(end) = lower[start..]
            .find(end_marker)
            .map(|offset| start + offset + end_marker.len())
        else {
            return result;
        };
        cursor = if end_marker == "-->" {
            end
        } else {
            let Some(end) = lower[end..].find('>').map(|offset| end + offset + 1) else {
                return result;
            };
            end
        };
    }
    result.push_str(&html[cursor..]);
    result
}

async fn answer_captcha(
    session: &mut Session,
    page: &Url,
    spec: &CasCaptcha,
    handler: Option<&crate::captcha::Handler>,
) -> Result<Vec<(&'static str, String)>, String> {
    let handler = handler.ok_or("学校要求图片验证码，请在 App 内完成登录")?;
    loop {
        let mut url = spec.url.clone();
        url.query_pairs_mut()
            .append_pair("r", &cache_buster().to_string());
        let mut request = session
            .client
            .get(url.clone())
            .header(ACCEPT, "image/*")
            .header(REFERER, page.as_str());
        if let Some(cookie) = session.cookies.header(&url) {
            request = request.header(COOKIE, cookie);
        }
        let response = request.send().await.map_err(|_| "验证码图片连接失败")?;
        session.cookies.absorb(&url, response.headers());
        let image = crate::captcha::image(response).await?;
        match handler.prompt("学校统一认证验证码", image).await? {
            crate::captcha::Answer::Refresh => continue,
            crate::captcha::Answer::Submit(text) => {
                let mut fields = vec![("captcha", text.to_ascii_lowercase())];
                if let Some(id) = &spec.id {
                    fields.push(("captchaId", id.clone()));
                }
                return Ok(fields);
            }
            crate::captcha::Answer::Cancel => unreachable!(),
        }
    }
}

fn challenge_id() -> String {
    use aes_gcm::aead::{rand_core::RngCore, OsRng};
    let mut bytes = [0u8; 16];
    OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}
fn cas_login_url() -> Url {
    let mut url = Url::parse(&format!("https://{CAS_HOST}/login")).unwrap();
    url.query_pairs_mut().append_pair("service", CAS_SERVICE);
    url
}
#[cfg(test)]
fn login_url() -> Url {
    let mut url = Url::parse(&format!("{ORIGIN}{CAS_PREFIX}/login")).unwrap();
    url.query_pairs_mut().append_pair("service", CAS_SERVICE);
    url
}
fn is_cas_login(url: &Url) -> bool {
    trusted_https(url)
        && url.fragment().is_none()
        && match url.host_str() {
            Some(HOST) => url.path() == format!("{CAS_PREFIX}/login"),
            Some(CAS_HOST) => url.path() == "/login",
            _ => false,
        }
        && url.query_pairs().count() == 1
        && url
            .query_pairs()
            .any(|(key, value)| key == "service" && value == CAS_SERVICE)
}
fn trusted_https(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port_or_known_default() == Some(443)
        && url.username().is_empty()
        && url.password().is_none()
}

/// WebVPN asks visitors without a fingerprinted ticket for a FingerprintJS
/// visitor id and then redirects to /set-fingerprint. The page only computes
/// the id in JavaScript; the server accepts any opaque value, so the native
/// flow completes the hop without a webview.
fn complete_fingerprint(url: &mut Url, visitor: &str) {
    if url.scheme() != "https" || url.host_str() != Some(HOST) || url.path() != "/fingerprint" {
        return;
    }
    let carried: Vec<(String, String)> = url
        .query_pairs()
        .filter(|(key, _)| key != "fingerprint")
        .map(|(key, value)| (key.into_owned(), value.into_owned()))
        .collect();
    let mut step = Url::parse(&format!("{ORIGIN}/set-fingerprint")).unwrap();
    {
        let mut query = step.query_pairs_mut();
        for (key, value) in carried {
            query.append_pair(&key, &value);
        }
        query.append_pair("fingerprint", visitor);
    }
    *url = step;
}

/// Establish a fingerprinted WebVPN visitor ticket without following the
/// redirect into the proxied CAS page.
async fn warm_visitor(session: &mut Session) -> Result<(), String> {
    let mut url = Url::parse(ORIGIN).unwrap();
    url.set_path("/set-fingerprint");
    url.query_pairs_mut()
        .append_pair("fingerprint", &session.visitor);
    let mut request = session
        .client
        .get(url.clone())
        .header(ACCEPT, "text/html")
        .header("Cache-Control", "no-cache");
    if let Some(cookie) = session.cookies.header(&url) {
        request = request.header(COOKIE, cookie);
    }
    let response = request
        .send()
        .await
        .map_err(|_| "校外服务连接失败，请稍后重试")?;
    session.cookies.absorb(&url, response.headers());
    if !response.status().is_success() && !response.status().is_redirection() {
        return Err(format!("校外服务返回 HTTP {}", response.status().as_u16()));
    }
    Ok(())
}

fn validate(url: &Url) -> Result<(), String> {
    if is_cas_login(url) {
        return Ok(());
    }
    if !trusted_https(url) || url.host_str() != Some(HOST) || url.fragment().is_some() {
        return Err("校外服务跳转地址不受信任".into());
    }
    let path = url.path();
    if path == "/fingerprint" {
        return Err("校外校验步骤未完成，请重试".into());
    }
    if matches!(
        path,
        "/" | "/login" | "/token-login" | "/user/info" | "/set-fingerprint"
    ) || path == format!("{PORTAL_PREFIX}/login")
        || path == format!("{PORTAL_PREFIX}/wengine-vpn-token-login")
    {
        Ok(())
    } else {
        Err("校外认证跳转路径不受支持".into())
    }
}
fn execution(html: &str, id: &str) -> Result<String, String> {
    let (form, contents) = tag_blocks(html, "form")
        .into_iter()
        .find(|(tag, _)| attribute(tag, "id").as_deref() == Some(id))
        .ok_or("统一认证页面格式发生变化")?;
    if attribute(form, "method").is_none_or(|value| !value.eq_ignore_ascii_case("post"))
        || attribute(form, "action").is_some_and(|value| !value.is_empty())
    {
        return Err("统一认证表单地址发生变化".into());
    }
    input_value(contents, "execution")
        .filter(|value| !value.is_empty() && value.len() <= 65536)
        .ok_or_else(|| "统一认证页面缺少有效状态".into())
}
async fn body(response: Response) -> Result<String, String> {
    use futures_util::StreamExt;
    let mut bytes = Vec::new();
    let mut chunks = response.bytes_stream();
    while let Some(chunk) = chunks.next().await {
        let chunk = chunk.map_err(|_| "校外服务响应读取失败")?;
        if bytes.len() + chunk.len() > 2 * 1024 * 1024 {
            return Err("校外服务响应过大".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}
async fn get(session: &mut Session, mut url: Url) -> Result<(Url, String), String> {
    for _ in 0..10 {
        complete_fingerprint(&mut url, &session.visitor);
        validate(&url)?;
        let mut request = session
            .client
            .get(url.clone())
            .header(ACCEPT, "text/html,application/json")
            .header("Cache-Control", "no-cache");
        if let Some(cookie) = session.cookies.header(&url) {
            request = request.header(COOKIE, cookie);
        }
        let response = request
            .send()
            .await
            .map_err(|_| "校外服务连接失败，请稍后重试")?;
        session.cookies.absorb(&url, response.headers());
        if response.status().is_redirection() {
            let location = response
                .headers()
                .get(LOCATION)
                .and_then(|value| value.to_str().ok())
                .ok_or("校外重定向缺少地址")?;
            url = url.join(location).map_err(|_| "校外重定向无效")?;
            continue;
        }
        if !response.status().is_success() {
            return Err(format!("校外服务返回 HTTP {}", response.status().as_u16()));
        }
        return Ok((url, body(response).await?));
    }
    Err("校外认证跳转过多".into())
}
async fn post(
    session: &mut Session,
    url: Url,
    fields: &[(&str, String)],
) -> Result<(Url, String), String> {
    validate(&url)?;
    if !is_cas_login(&url) {
        return Err("统一认证提交地址不受信任".into());
    }
    let mut request = session
        .client
        .post(url.clone())
        .header(reqwest::header::ORIGIN, url.origin().ascii_serialization())
        .header(REFERER, url.as_str())
        .form(fields);
    if let Some(cookie) = session.cookies.header(&url) {
        request = request.header(COOKIE, cookie);
    }
    let response = request
        .send()
        .await
        .map_err(|_| "统一认证响应未确认，请重新打开校外访问")?;
    session.cookies.absorb(&url, response.headers());
    if matches!(response.status().as_u16(), 307 | 308) {
        return Err("统一认证要求重复提交凭据，已停止".into());
    }
    if response.status().is_redirection() {
        let location = response
            .headers()
            .get(LOCATION)
            .and_then(|value| value.to_str().ok())
            .ok_or("统一认证重定向缺少地址")?;
        return get(
            session,
            url.join(location).map_err(|_| "统一认证重定向无效")?,
        )
        .await;
    }
    if !response.status().is_success() {
        let status = response.status();
        if status.as_u16() == 423 {
            return Err("学校统一认证暂时限制登录，请稍后重试".into());
        }
        let text = body(response).await?;
        if is_cas_login(&url) {
            if execution_form_present(&text, "formToken") {
                return Err("短信验证码未通过，请重试".into());
            }
            if execution_form_present(&text, "loginForm") {
                return Err("统一认证账号或密码不正确".into());
            }
        }
        return Err(format!("统一认证返回 HTTP {}", status.as_u16()));
    }
    Ok((url, body(response).await?))
}
async fn verified_account(session: &mut Session, account: &str) -> Result<bool, String> {
    let (url, text) = match get(session, Url::parse(&format!("{ORIGIN}/user/info")).unwrap()).await
    {
        Ok(page) => page,
        Err(_) => return Ok(false),
    };
    Ok(url.host_str() == Some(HOST)
        && url.path() == "/user/info"
        && serde_json::from_str::<serde_json::Value>(&text)
            .ok()
            .is_some_and(|value| value["username"].as_str() == Some(account)))
}

pub(super) fn wire_url(url: &Url) -> Url {
    let mut wire = Url::parse(ORIGIN).unwrap();
    wire.set_path(&format!("{BILLING_PREFIX}{}", url.path()));
    wire.set_query(url.query());
    wire
}
pub(super) fn canonical_url(mut url: Url) -> Url {
    if url.scheme() == "https"
        && url.port_or_known_default() == Some(443)
        && matches!(url.host_str(), Some(HOST | BILLING_HOST))
        && url.username().is_empty()
        && url.password().is_none()
    {
        if let Some(path) = url
            .path()
            .strip_prefix(BILLING_PREFIX)
            .filter(|path| path.starts_with('/'))
        {
            let path = path.to_string();
            let _ = url.set_host(Some(BILLING_HOST));
            url.set_path(&path);
        }
    }
    url
}

#[cfg(test)]
mod tests {
    use super::*;

    fn direct_cas_login() -> Url {
        let mut url = Url::parse("https://cas.bjut.edu.cn/login").unwrap();
        url.query_pairs_mut().append_pair("service", CAS_SERVICE);
        url
    }

    #[test]
    fn school_cas_redirect_requires_the_registered_webvpn_service() {
        let url = direct_cas_login();
        assert!(validate(&url).is_ok());
        for wrong in [
            url.join("/login").unwrap(),
            url.join("/logout?service=https://webvpn.bjut.edu.cn/")
                .unwrap(),
            url.join("?service=https://uc.bjut.edu.cn/").unwrap(),
            url.join("#fragment").unwrap(),
        ] {
            assert!(validate(&wrong).is_err(), "{wrong}");
        }
        let mut duplicate = url;
        duplicate
            .query_pairs_mut()
            .append_pair("service", CAS_SERVICE);
        assert!(validate(&duplicate).is_err());
    }

    #[test]
    fn direct_cas_challenge_stays_on_its_login_origin() {
        let page = direct_cas_login();
        assert!(cas_captcha("<form id='loginForm'></form>", &page)
            .unwrap()
            .is_none());
        let image = "<script>config.captcha = {type: 'image', id: 'fixture-id'}</script>";
        let spec = cas_captcha(image, &page).unwrap().unwrap();
        assert_eq!(spec.url.host_str(), Some(CAS_HOST));
        assert_eq!(spec.url.path(), "/captcha");
        let cross_origin = "<input name='captcha'><img src='https://webvpn.bjut.edu.cn/captcha'>";
        assert!(cas_captcha(cross_origin, &page).is_err());
    }

    #[test]
    fn dynamic_cas_image_uses_config_instead_of_javascript_template_as_url() {
        let html = r#"<form id="loginForm" method="post" action="">
          <input name="execution" value="fixture"><div id="captchaDiv"></div></form>
          <script>vpn_eval((function(){
            config.captcha = { type: 'image', id: 'fixture-image-id' };
            function captchaUrl() { return 'captcha?captchaId=' + config.captcha.id + '&r=' + Math.random(); }
            captchaDiv.append('<input name="captcha">');
            captchaDiv.append('<img src="' + captchaUrl() + '"/>');
          }).toString().slice(12,-2),"");</script>"#;
        let spec = cas_captcha(html, &login_url()).unwrap().unwrap();
        assert_eq!(spec.url.path(), format!("{CAS_PREFIX}/captcha"));
        assert_eq!(
            spec.url.query_pairs().collect::<Vec<_>>(),
            vec![("captchaId".into(), "fixture-image-id".into())]
        );
        assert!(
            spec.id.is_none(),
            "script id must not become an extra login field"
        );
        assert!(!input_named(&captcha_markup(html), "captcha"));
        let templates_only = r#"<form id='loginForm'></form>
          <script>var template = '<input name="captcha"><img src="\' + captchaUrl() + \'">';</script>
          <!-- <input name='captcha'><img src='/captcha'> -->"#;
        assert!(cas_captcha(templates_only, &login_url()).unwrap().is_none());
        assert!(cas_captcha(
            "<script>config.captcha={type:'slider',id:'fixture'};</script>",
            &login_url()
        )
        .is_err());
        assert!(cas_captcha(
            "<script>config.captcha={type:'image',id:someFunction()};</script>",
            &login_url()
        )
        .is_err());
    }

    #[test]
    #[ignore = "requires a locally saved anonymous CAS page; contains transient cookies/tokens"]
    fn validates_local_dynamic_captcha_page() {
        let path = std::env::var("BJUT_WEBVPN_TEST_PAGE").expect("provide local page path");
        let html = std::fs::read_to_string(path).unwrap();
        let spec = cas_captcha(&html, &login_url())
            .expect("captcha parsing failed")
            .expect("page must request an image");
        assert!(spec.url.host_str() == Some(HOST));
        assert!(spec.url.path() == format!("{CAS_PREFIX}/captcha"));
        assert!(spec
            .url
            .query_pairs()
            .any(|(key, value)| key == "captchaId" && valid_captcha_id(&value)));
    }
    #[test]
    fn captcha_is_scoped_to_the_proxied_cas_session() {
        let html = "<input name='captcha'><input name='captchaId' value='fixture-id'>";
        let spec = cas_captcha(html, &login_url()).unwrap().unwrap();
        assert_eq!(spec.url.host_str(), Some(HOST));
        assert_eq!(spec.url.path(), format!("{CAS_PREFIX}/captcha"));
        assert_eq!(spec.id.as_deref(), Some("fixture-id"));
        let relative = "<input name='captcha'><img src='/captcha?captchaId=fixture'>";
        assert_eq!(
            cas_captcha(relative, &login_url())
                .unwrap()
                .unwrap()
                .url
                .host_str(),
            Some(HOST)
        );
        assert!(cas_captcha(
            "<input name='captcha'><img src='https://evil.test/captcha'>",
            &login_url()
        )
        .is_err());
        assert!(cas_captcha(
            "<div id='captchaParent' style='display:none'></div>",
            &login_url()
        )
        .unwrap()
        .is_none());
    }
    #[test]
    fn only_school_sso_redirects_are_accepted() {
        assert!(validate(&login_url()).is_ok());
        for raw in [
            "http://webvpn.bjut.edu.cn/login",
            "https://webvpn.bjut.edu.cn.evil.test/login",
            "https://webvpn.bjut.edu.cn:8443/login",
            "https://u:p@webvpn.bjut.edu.cn/login",
            "https://webvpn.bjut.edu.cn/https/untrusted/login",
        ] {
            assert!(validate(&Url::parse(raw).unwrap()).is_err());
        }
        let mut wrong = login_url();
        wrong.set_query(Some("service=https://evil.test/"));
        assert!(validate(&wrong).is_err());
    }

    #[test]
    fn fingerprint_redirect_is_completed_without_a_browser() {
        let entry = Url::parse(ORIGIN).unwrap();
        assert!(validate(&entry.join("/login").unwrap()).is_ok());
        assert!(validate(&entry.join("/set-fingerprint").unwrap()).is_ok());
        assert!(validate(&entry.join("/fingerprint").unwrap()).is_err());
        let mut step = entry.join("/fingerprint").unwrap();
        complete_fingerprint(&mut step, "0123456789abcdef0123456789abcdef");
        assert_eq!(step.path(), "/set-fingerprint");
        assert_eq!(
            step.query_pairs().collect::<Vec<_>>(),
            vec![(
                "fingerprint".into(),
                "0123456789abcdef0123456789abcdef".into()
            )]
        );
        assert!(validate(&step).is_ok());
        let mut callback = entry
            .join("/fingerprint?cas_login=true&ticket=ST-1-fixture")
            .unwrap();
        complete_fingerprint(&mut callback, "fixture-visitor");
        assert!(callback
            .query_pairs()
            .any(|(key, value)| key == "ticket" && value == "ST-1-fixture"));
        assert!(callback
            .query_pairs()
            .any(|(key, value)| key == "cas_login" && value == "true"));
        assert_eq!(
            callback
                .query_pairs()
                .filter(|(key, _)| key == "fingerprint")
                .count(),
            1
        );
        let mut foreign = Url::parse("https://example.test/fingerprint").unwrap();
        complete_fingerprint(&mut foreign, "fixture-visitor");
        assert_eq!(foreign.as_str(), "https://example.test/fingerprint");
        for url in [
            entry.join("/fingerprint/other").unwrap(),
            Url::parse("http://webvpn.bjut.edu.cn/fingerprint").unwrap(),
        ] {
            assert!(validate(&url).is_err());
        }
    }
    #[test]
    fn proxy_routes_preserve_billing_paths_and_do_not_accept_other_hosts() {
        let url = Url::parse("https://jfself.bjut.edu.cn/Self/dashboard?q=1").unwrap();
        let wire = wire_url(&url);
        assert_eq!(wire.host_str(), Some(HOST));
        assert!(wire.path().starts_with(BILLING_PREFIX));
        assert_eq!(canonical_url(wire), url);
        let foreign = Url::parse(&format!(
            "https://evil.test{BILLING_PREFIX}/Self/login/verify"
        ))
        .unwrap();
        assert_eq!(canonical_url(foreign.clone()), foreign);
    }
    #[test]
    fn cas_execution_can_exceed_credential_manager_limits() {
        let value = "x".repeat(16000);
        let html=format!("<form id='formToken' method='post' action=''><input name='execution' value='{value}'><input name='token'></form>");
        assert_eq!(execution(&html, "formToken").unwrap(), value);
        assert!(execution(
            &html.replace("action=''", "action='https://evil.test/'"),
            "formToken"
        )
        .is_err());
    }

    #[test]
    fn sms_challenges_expire_and_do_not_survive_credential_changes() {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(async {
        let mut manager = Manager::default();
        manager.bind_credentials([1; 32]);
        let session = Session {
            id: "fixture".into(),
            visitor: "fixture-visitor".into(),
            client: Client::new(),
            cookies: CookieJar::default(),
        };
        let html = "<form id='formToken' method='post' action=''><input name='execution' value='fixture-state'><input name='token'></form>";
        let result = manager
            .finish_or_challenge("fixture", session.clone(), direct_cas_login(), html.into(), None)
            .await
            .unwrap();
        assert_eq!(result.stage, "sms");
        assert_eq!(manager.pending.as_ref().unwrap().action.host_str(), Some(CAS_HOST));
        let id = result.challenge_id.unwrap();
        // Every verification below must stop locally before any HTTP request.
        assert!(manager
            .verify(&id, "12", false, None)
            .await
            .err().unwrap()
            .contains("6 位"));
        assert!(manager.verify("different", "123456", false, None).await.is_err());
        manager.pending.as_mut().unwrap().last_send = Some(Instant::now());
        assert!(manager
            .verify(&id, "", true, None)
            .await
            .err().unwrap()
            .contains("稍后"));
        manager.pending.as_mut().unwrap().expires = Instant::now() - Duration::from_secs(1);
        assert!(manager
            .verify(&id, "123456", false, None)
            .await
            .err().unwrap()
            .contains("过期"));
        manager.cancel("different");
        assert!(manager.pending.is_some());
        manager.cancel(&id);
        assert!(manager.pending.is_none());
        manager.accept("fixture", session);
        assert!(manager.session("different").is_err());
        let first_id = manager.session("fixture").unwrap().id;
        manager.bind_credentials([1; 32]);
        assert_eq!(manager.session("fixture").unwrap().id, first_id);
        manager.bind_credentials([2; 32]);
        assert!(manager.session("fixture").is_err());
        });
    }

    #[test]
    fn shared_upstream_cookie_cannot_substitute_another_billing_account() {
        let html = r#"<script>(function (user) { window.user = user || {}; })({"userName":"fixture-a","leftMoney":1});</script>"#;
        assert!(dashboard_account_matches(html, "fixture-a"));
        assert!(!dashboard_account_matches(html, "fixture-b"));
        assert!(!dashboard_account_matches(
            "<html>学校 WebVPN 登录</html>",
            "fixture-a"
        ));
    }

    #[test]
    fn rewritten_billing_forms_are_validated_without_losing_cookie_scope() {
        let base = Url::parse(BILLING_LOGIN_URL).unwrap();
        let html = format!("<form method='post' action='{BILLING_PREFIX}/Self/login/verify;jsessionid=fixture'><input name='account'><input name='password'><input name='code'><input name='checkcode' value='1234'></form>");
        let action = login_action_for(&html, &base, VpnCompatibility::High).unwrap();
        assert_eq!(action.host_str(), Some(BILLING_HOST));
        assert_eq!(action.path(), "/Self/login/verify;jsessionid=fixture");
        let mut cookies = CookieJar::default();
        let mut headers = HeaderMap::new();
        headers.insert(
            SET_COOKIE,
            "wengine_vpn_ticketwebvpn_bjut_edu_cn=fixture; Path=/; Secure; HttpOnly"
                .parse()
                .unwrap(),
        );
        cookies.absorb(&Url::parse(ORIGIN).unwrap(), &headers);
        assert!(cookies.header(&base).is_none());
        assert!(cookies
            .header(&wire_url(&action))
            .unwrap()
            .contains("=fixture"));
    }
}
