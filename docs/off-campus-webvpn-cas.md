# 校外访问两项优化：去掉浏览器校验、去掉图片验证码（2026-12-03）

本文记录「计费系统 → 校外访问」两项优化的结论、实测依据和落地方式。方案已于 2026-12-03 落地，并合入本仓库的 WebVPN 优化提交（由 `d09a0d4` 修订而来）；文中的函数名与文件结构以当前提交为准。

## 结论

1. **“浏览器校验”不是真人校验。** WebVPN 对没有指纹标记的访客插入 `/fingerprint` 页面，页面用 FingerprintJS 算一个 `visitorId`，再跳 `/set-fingerprint?fingerprint=…`。服务端接受任意不透明值，原生 HTTP 直接合成这一跳即可，**不需要 WebView，也不需要系统浏览器**。
2. **图片验证码只出现在 WebVPN 代理出来的 CAS 页**（`/https/<CAS_PREFIX>/login`），直连 `cas.bjut.edu.cn` 的登录页没有。改为「直连 CAS 登录 → 取 service ticket → 回调 `webvpn/login?cas_login=true&ticket=…`」，即可全程不出现图片验证码；CAS 已登录（持有 TGC）时连登录表单都没有，直接进入短信验证。

用户实测（2026-12-03）：CAS 已登录时打开

```
https://cas.bjut.edu.cn/login?service=https%3A%2F%2Fwebvpn.bjut.edu.cn%2Flogin%3Fcas_login%3Dtrue
```

无图片验证码，直接进入短信验证码步骤。

---

## 1. 现状与链路

匿名访客（空 cookie jar，App 的 Chrome/138 UA）实际链路：

| 请求 | 状态 | 跳转/结果 |
|---|---|---|
| `GET https://webvpn.bjut.edu.cn/` | 302 | `/login`，下发 `wengine_vpn_ticket…` |
| `GET /login` | 302 | `/fingerprint` |
| `GET /fingerprint` | 200 | 687 B HTML，加载 FingerprintJS |
| `GET /set-fingerprint?fingerprint=<32hex>` | 302 | `/login` |
| `GET /login` | 302 | `/https/<CAS_PREFIX>/login?service=…` |
| `GET` 代理 CAS 页 | 200 | 12658 B；风控时含 `config.captcha` |

`/fingerprint` 全文只有一段脚本：

```js
const fpRes = await FingerprintJS.load().then(f => f.get())
currentParams.set('fingerprint', fpRes.visitorId)
window.location.href = '/set-fingerprint?' + currentParams.toString()
```

直连 CAS 页（同一 service 参数）：

| 请求 | 结果 |
|---|---|
| `GET https://cas.bjut.edu.cn/login?service=…` | 200，10774 B，**无 `config.captcha`** |
| 错误凭据 POST | 401 `Invalid credentials.` |
| 连续 3 次错误 | 仍 401，仍无验证码 |

代理 CAS 页在风控触发后：

| 场景 | 结果 |
|---|---|
| 同会话失败 1 次后的下一页 | 出现 `config.captcha = {type:'image', id:…}` |
| 继续失败 | `423 Locked`：`Access Denied for user [...] from IP Address [...]` |
| 换新 jar | 有时恢复无验证码，说明是会话/风控状态而非固定步骤 |

票据回调仍然可用（假票据测试）：

```
GET https://webvpn.bjut.edu.cn/login?cas_login=true&ticket=ST-1-fixture
→ 200，页面含
  INVALID_TICKET: Ticket 'ST-1-fixture' not recognized
```

说明 WebVPN 会拿票据去 CAS 校验；**真票据可直接换会话，不经过登录表单，也就没有图片验证码**。

另一个必须注意的细节：回调现在会先被 `/fingerprint` 插一步。

```
GET /login?cas_login=true&ticket=…  → 302 /fingerprint?cas_login=true&ticket=…
```

不完成这步（或路径被拒），票据就丢了，最后落回代理登录页——看起来就像“先登录 CAS 失效”。

---

## 2. 优化一：`/fingerprint` 用原生 HTTP 完成

### 2.1 原理

- `/fingerprint` 只是一段客户端脚本，服务端不校验 `visitorId` 的来源与格式。
- 实测：32 位十六进制、1 个字符、甚至空值都能通过，返回 302 `/login`。
- 该步骤的作用是把“访客 ticket”标记为已指纹；标记后再访问 `/login` 才会 302 到代理 CAS。
- 因此原生只需一次 `GET /set-fingerprint?fingerprint=<id>`，**不加载页面、不执行 JS**。

### 2.2 实现要点

`Session` 增加一个会话内稳定的 visitor id（32 hex，形状与 FingerprintJS 一致）：

```rust
#[derive(Clone)]
pub(crate) struct Session {
    pub(crate) id: String,
    visitor: String,
    pub(crate) client: Client,
    pub(crate) cookies: CookieJar,
}
```

重定向目标改写（`webvpn.rs`，`get()` 循环入口调用一次即可覆盖所有跳转）：

```rust
fn complete_fingerprint(url: &mut Url, visitor: &str) {
    if url.scheme() != "https"
        || url.host_str() != Some(HOST)
        || url.path() != "/fingerprint"
    {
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
```

`validate()` 放行精确路径 `/set-fingerprint`；`/fingerprint` 的 `BrowserRequired` 分支保留为不可达的兜底，或直接删除。

### 2.3 去掉浏览器阶段

- [`src-tauri/src/billing/webvpn.rs`](../src-tauri/src/billing/webvpn.rs) `browser_handoff`、`LoginError::BrowserRequired`：删除，`begin_native` / `verify_native` 回到 `Result<_, String>`。
- [`src-tauri/src/lib.rs`](../src-tauri/src/lib.rs) `open_official_billing_webvpn`：删除 `app.opener().open_url(...)` 兜底；内嵌窗口创建失败时返回明确错误，不再外跳。
- [`src/billing-webvpn.ts`](../src/billing-webvpn.ts)：删除 `browser_required` 分支、`data-browser` 按钮与 `openOfficial(false)` 自动调用。
- [`scripts/app-regression.ts`](../scripts/app-regression.ts) 的 `webvpn-browser` fixture：改为断言“无浏览器阶段、直接 ready”。
- Android `OfficialBillingActivity`：随命令一并删除（其 Cookie 独立，无法回流到原生会话），AndroidManifest 同步移除。

### 2.4 安全边界

- 只允许 `https`、`webvpn.bjut.edu.cn:443`、无 userinfo、无 fragment。
- `visitor` 只由本地 `challenge_id()` 生成，不接受服务端任意值。
- 不接受 `/fingerprint` 之外的路径改写，避免把重定向变成任意地址请求。
- 保持 `no_proxy()`，不持久化 ticket 与 visitor。

### 2.5 稳定性取舍

`challenge_id()` 是每次会话随机，每次登录都像“新设备”。若学校做多设备/异常登录风控，可改为进程内固定，或持久化一个安装盐再派生 32 hex（代价是引入设备标识，需在隐私说明中写清）。当前先按会话随机落地即可。

---

## 3. 优化二：直连 CAS 取票，绕开代理登录页

### 3.1 原理

- 图片验证码是 CAS（经 WebVPN 代理）页面的风控产物，只在 `/https/<CAS_PREFIX>/login` 出现。
- 直连 `cas.bjut.edu.cn` 的登录页没有验证码；POST 会直接进入凭据校验（错误凭据返回 401），不会先要求图片验证码。
- 把 `service` 设为 `https://webvpn.bjut.edu.cn/login?cas_login=true`，CAS 成功后直接带 `ticket=ST-…` 跳回 WebVPN；WebVPN 校验票据后建立会话。
- CAS 已登录（浏览器/客户端持有 TGC）时，GET 该 service URL 会直接 302 带票，**没有登录表单，也没有图片验证码**，随后进入短信步骤（用户实测）。

### 3.2 时序

```
[App]  GET  /set-fingerprint?fingerprint=<id>        (建立已指纹访客 ticket)
[App]  GET  https://cas.bjut.edu.cn/login?service=https%3A%2F%2Fwebvpn.bjut.edu.cn%2Flogin%3Fcas_login%3Dtrue
         ├─ 302 → https://webvpn.bjut.edu.cn/login?cas_login=true&ticket=ST-…   (已有 TGC)
         └─ 200 登录页（无验证码）→ POST username/password/execution
                 ├─ 302 → 同上（带 ticket）
                 ├─ 200 formToken → 短信验证 → 再提交
                 └─ 401 → 凭据错误，停止（不要连击，避免 423）
[App]  GET  https://webvpn.bjut.edu.cn/login?cas_login=true&ticket=ST-…
         └─ 可能 302 /fingerprint?cas_login=true&ticket=… → 原生 set-fingerprint → 再回调
[App]  GET  /user/info  → JSON 含 username，确认会话
[App]  计费接口走 webvpn 代理
```

### 3.3 代码骨架

```rust
const CAS_ORIGIN: &str = "https://cas.bjut.edu.cn";

fn cas_service_url() -> Url {
    let mut url = Url::parse(&format!("{CAS_ORIGIN}/login")).unwrap();
    url.query_pairs_mut()
        .append_pair("service", &format!("{ORIGIN}/login?cas_login=true"));
    url
}

async fn cas_ticket(
    session: &mut Session,
    account: &str,
    password: &str,
    captcha: Option<&crate::captcha::Handler>,
) -> Result<String, String> {
    let (mut url, mut html) = get_cas(session, cas_service_url()).await?;
    for _ in 0..3 {
        if let Some(ticket) = ticket_from(&url) {
            return Ok(ticket);
        }
        let execution = execution(&html, "loginForm")?;
        let mut fields = vec![
            ("username", account.to_string()),
            ("password", password.to_string()),
            ("type", "username_password".into()),
            ("execution", execution),
            ("_eventId", "submit".into()),
        ];
        // 直连页正常没有验证码；真遇到风控就沿用现有图片提示
        if let Some(spec) = cas_captcha(&html, &url)? {
            fields.extend(answer_captcha(session, &url, &spec, captcha).await?);
        }
        let (next, body) = post_cas(session, url, &fields).await?;
        if let Some(ticket) = ticket_from(&next) {
            return Ok(ticket);
        }
        url = next;
        html = body;
        if !is_direct_cas_login(&url) || !execution_form_present(&html, "loginForm") {
            return Err("统一认证未返回票据".into());
        }
    }
    Err("统一认证登录未通过".into())
}
```

要点：

- `get_cas` / `post_cas` 是示意函数，实现时新增：只允许 `cas.bjut.edu.cn`，手动跟 302；**遇到 302 先解析 `ticket`，不要直接跟过去**。
- 表单结构与代理页一致，`execution()`、`cas_captcha()` 可直接复用；密码是明文表单，无额外加密。
- `service` 必须精确为 `https://webvpn.bjut.edu.cn/login?cas_login=true`，否则签出的票据 WebVPN 不认。
- 直连 CAS 的表单解析可参考现有 [`campus_services.rs`](../src-tauri/src/campus_services.rs) 的 `cas_login_form`（UC 登录已在用直连 CAS，并明确“拒绝后不自动重试，避免触发验证码”）。

### 3.4 回调与 WebVPN 会话

```rust
let ticket = cas_ticket(&mut session, account, password, captcha).await?;

let mut callback = Url::parse(&format!("{ORIGIN}/login")).unwrap();
callback.query_pairs_mut()
    .append_pair("cas_login", "true")
    .append_pair("ticket", &ticket);

let (url, html) = get(&mut session, callback).await?; // 含 /fingerprint 原生步骤
finish_or_challenge(account, session, url, html, None).await
```

顺序要求：**先建立已指纹的 visitor，再交票据**。ticket 一次性、短时效，中间不要等待人工操作。

### 3.5 短信分支

`finish_or_challenge` 现在只认 `is_cas_login(&url) && html.contains("formToken")`，即代理路径。直连 CAS 的短信页在 `cas.bjut.edu.cn`，需要：

- 新增 `is_direct_cas_login`（host `cas.bjut.edu.cn`、path `/login`、带 `service`）；
- 把 `Pending.action` 的 host 放宽到直连 CAS；
- `post` 允许直连 CAS 的 `/login` 提交 `submitToken` / `sendToken`；
- 短信页仍只提交 6 位数字，失败 3 次停止，不循环。

### 3.6 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| `423 Locked` + `Access Denied for user [...] from IP [...]` | 代理登录连续失败，账号+IP 被锁 | 立即停止，不重试；提示稍后再试 |
| 回调后又回到登录页 | 票据被 `/fingerprint` 拦下或已消费 | 先 warm visitor，票据到手立即回调 |
| 回调 200 但含 `INVALID_TICKET` | 票据过期/被用过/`service` 不匹配 | 重新走 CAS，不要复用票据 |
| 直连页也出现图片验证码 | 风控升级 | 保留现有图片提示作为兜底，不自动 OCR |

---

## 4. 端到端流程（合并后）

1. 选择账号 → `begin_billing_webvpn`。
2. 建立 WebVPN visitor：`GET /set-fingerprint?fingerprint=<32hex>`（或 `GET /` 后由 `complete_fingerprint` 改写）。
3. 直连 CAS：`GET https://cas.bjut.edu.cn/login?service=https%3A%2F%2Fwebvpn.bjut.edu.cn%2Flogin%3Fcas_login%3Dtrue`。
4. 需要时提交账号密码（无验证码）；`401` 只重试有限次，`423` 立即停止。
5. 从 302 的 `Location` 取 `ticket`。
6. `GET https://webvpn.bjut.edu.cn/login?cas_login=true&ticket=…`，途中如遇 `/fingerprint?…&ticket=…` 用原生步骤完成。
7. 如返回 `formToken` → 短信验证（`verify_billing_webvpn`），成功后继续。
8. `GET /user/info` 返回该账号 JSON → `ready`。
9. 计费请求走 `webvpn::wire_url`，不再触发登录。

---

## 5. 落地清单（已实现）

| 文件 | 位置 | 改动 |
|---|---|---|
| `src-tauri/src/billing/webvpn.rs` | `Session` | 增加 `visitor` 字段 |
| 同上 | `get()` | 循环入口调用 `complete_fingerprint` |
| 同上 | `validate()` | 放行精确路径 `/set-fingerprint` |
| 同上 | `begin()` / `begin_native()` | 改为直连 CAS 取票 + 回调 |
| 同上 | `browser_handoff` / `LoginError` | 删除浏览器阶段 |
| 同上 | `finish_or_challenge` | 支持直连 CAS 的短信页 |
| `src-tauri/src/lib.rs` | `open_official_billing_webvpn` | 删除 `open_url` 外跳兜底 |
| `src/billing-webvpn.ts` | `LoginStatus` / 弹窗 | 删除 `browser_required` 与 `data-browser` |
| `scripts/app-regression.ts` | `begin_billing_webvpn` fixture | 改为断言无浏览器阶段 |
| `src-tauri/gen/android/.../OfficialBillingActivity` | 整个 Activity | 删除（命令移除后不可达） |
| `src-tauri/src/billing/webvpn.rs` | `#[cfg(test)]` | 新增 fingerprint 改写、直连票据解析、401/423 分支测试 |

---

## 6. 验证清单

### 6.1 无需账号

```bash
# 1) 指纹步骤
curl -sS -o /dev/null -D - https://webvpn.bjut.edu.cn/login
#    期望 302 /fingerprint
curl -sS -o /dev/null -D - 'https://webvpn.bjut.edu.cn/set-fingerprint?fingerprint=0123456789abcdef0123456789abcdef'
#    期望 302 /login
curl -sS -o /dev/null -D - https://webvpn.bjut.edu.cn/login
#    期望 302 /https/<CAS_PREFIX>/login?service=…

# 2) 直连 CAS 无验证码
curl -sS 'https://cas.bjut.edu.cn/login?service=https%3A%2F%2Fwebvpn.bjut.edu.cn%2Flogin%3Fcas_login%3Dtrue' | grep -c config.captcha
#    期望 0

# 3) 票据回调通道
curl -sS 'https://webvpn.bjut.edu.cn/login?cas_login=true&ticket=ST-1-fixture' | grep -o 'INVALID_TICKET[^<]*'
#    期望出现 INVALID_TICKET，说明校验通道正常
```

### 6.2 真实账号

1. 浏览器已登录 CAS，打开 3.1 的 service URL：应无图片验证码，直接进入短信。
2. App 端同一流程：不弹任何窗口、不弹图片验证码，只弹短信。
3. 成功后 `/user/info` 返回该账号，计费中心数据加载正常。
4. 负向：一次错误密码后停止重试，不出现 `423`；若出现，记录并等待解锁。

### 6.3 回归

- `npm run test:frontend`
- `cargo test --manifest-path src-tauri/Cargo.toml billing::webvpn`
- `npm run test:browser`（校外访问弹窗相关用例）

---

## 7. 风险与注意

- **不要对代理 CAS 重试**。失败一次就可能出验证码，再失败就是账号+IP 级 `423`，并且会影响同 IP 的其他登录。
- **票据只放内存**，一次性、短时效；TGC 也不要持久化。
- **UA 保持一致**（Chrome/138）；票据与风控可能绑定 UA。
- **服务地址精确匹配**，不要额外加 query，也不要改成 `http`。
- **直连 CAS 仍可能被风控**要求图片验证码；现有图片提示保留为兜底，不要默认上 OCR。
- **平台差异**：iOS 没有内嵌认证页；去掉外跳后应给出明确错误，而不是打开系统浏览器。
- 学校若调整 `service` 注册或回调参数（例如新增 `state`），需要重新抓包核对；本文的结论以 2026-12-03 的实测为准。

---

## 8. 附：关键响应片段

`/fingerprint`（687 B）：

```html
<script src="/wengine-vpn/js/js/iife.min.js"></script>
<script>
(async () => {
  const fpRes = await FingerprintJS.load().then(f => f.get())
  const p = new URLSearchParams(location.search)
  p.set('fingerprint', fpRes.visitorId)
  location.href = '/set-fingerprint?' + p.toString()
})()
</script>
```

代理 CAS 风控页：

```html
$("#captchaParent").show();
$("#captchaLabel").show();
config.captcha = { type: 'image', id: '<numeric-id>' };
```

`423`：

```json
{"status":423,"error":"Locked",
 "message":"Access Denied for user [<account>] from IP Address [<ip>]",
 "path":"/login"}
```
