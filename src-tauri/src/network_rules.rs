//! Signed data rules shared by foreground diagnostics, login and Android headless checks.
use base64::{engine::general_purpose::STANDARD, Engine};
use futures_util::StreamExt;
use minisign_verify::{PublicKey, Signature};
use reqwest::Url;
use serde::Deserialize;
use std::{
    future::Future,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, LazyLock, OnceLock, RwLock},
    time::Duration,
};

const BUILTIN: &str = include_str!("../../rules/v1.json");
const PUBLIC_KEY: &str = include_str!("../../rules/v1.pub");
const SOURCE: &str =
    "https://raw.githubusercontent.com/key-zhzr/BJUT-Auto-Login/main/rules/v1.bundle.json";
const MAX_BUNDLE: usize = 128 * 1024;
const REFRESH_INTERVAL: Duration = Duration::from_secs(6 * 3600);
const RETRY_INTERVAL: Duration = Duration::from_secs(30 * 60);

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct NetworkRulesV1 {
    schema: u32,
    pub(crate) revision: u64,
    pub(crate) campus: CampusRules,
    pub(crate) login: LoginRules,
    pub(crate) probes: ProbeRules,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CampusRules {
    pub(crate) public_ssids: Vec<String>,
    pub(crate) dorm_ssids: Vec<String>,
    pub(crate) dorm_prefixes: Vec<String>,
    pub(crate) dorm_signals: Vec<Vec<String>>,
    pub(crate) wifi_signals: Vec<Vec<String>>,
    pub(crate) lgn_signals: Vec<Vec<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct LoginRules {
    pub(crate) dorm: PortalLogin,
    pub(crate) wifi: PortalLogin,
    pub(crate) lgn: PortalLogin,
    pub(crate) lgn_program_index: String,
    pub(crate) lgn_page_index: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PortalLogin {
    pub(crate) path: String,
    pub(crate) callback: String,
    pub(crate) js_version: String,
    pub(crate) terminal_type: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ProbeRules {
    pub(crate) system: Vec<PublicProbe>,
    pub(crate) ipv4: Vec<PublicProbe>,
    pub(crate) ipv6: Vec<PublicProbe>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PublicProbe {
    pub(crate) url: String,
    pub(crate) expect: ProbeExpectation,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ProbeExpectation {
    NoContent,
    Apple,
    Microsoft,
    #[cfg(test)]
    Address,
}

impl PublicProbe {
    fn url(&self) -> Url {
        Url::parse(&self.url).expect("validated probe URL")
    }

    pub(crate) fn host(&self) -> String {
        self.url().host_str().unwrap_or_default().to_string()
    }

    pub(crate) fn label(&self) -> &'static str {
        match self.expect {
            ProbeExpectation::Apple => "Apple Captive Portal",
            ProbeExpectation::Microsoft => "Microsoft Connect Test",
            ProbeExpectation::NoContent if self.host() == "cp.cloudflare.com" => {
                "Cloudflare generate_204"
            }
            _ => "Google generate_204",
        }
    }
}

impl NetworkRulesV1 {
    fn parse(bytes: &[u8]) -> Result<Self, &'static str> {
        let rules: Self = serde_json::from_slice(bytes).map_err(|_| "规则格式无效")?;
        if rules.schema != 1 || rules.revision == 0 || rules.revision > 9_007_199_254_740_991 {
            return Err("不支持的规则版本");
        }
        let campus = &rules.campus;
        if ![
            &campus.public_ssids,
            &campus.dorm_ssids,
            &campus.dorm_prefixes,
        ]
        .into_iter()
        .all(|list| {
            (1..=32).contains(&list.len())
                && list.iter().all(|ssid| {
                    (3..=32).contains(&ssid.len())
                        && ssid.bytes().all(|byte| {
                            byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-'
                        })
                })
        }) || ![
            &campus.dorm_signals,
            &campus.wifi_signals,
            &campus.lgn_signals,
        ]
        .into_iter()
        .all(|list| {
            (1..=16).contains(&list.len())
                && list.iter().all(|group| {
                    (1..=8).contains(&group.len())
                        && group.iter().all(|signal| {
                            (4..=96).contains(&signal.len())
                                && signal.bytes().all(|byte| {
                                    byte.is_ascii_graphic() && !byte.is_ascii_uppercase()
                                })
                        })
                })
        }) {
            return Err("校园网识别规则无效");
        }
        let login = &rules.login;
        if !login.dorm.valid("eportal")
            || !login.wifi.valid("drcom")
            || !login.lgn.valid("eportal")
            || !token(&login.lgn_program_index)
            || !token(&login.lgn_page_index)
        {
            return Err("认证请求规则无效");
        }
        for list in [&rules.probes.system, &rules.probes.ipv4, &rules.probes.ipv6] {
            if !(1..=8).contains(&list.len()) || !list.iter().all(valid_probe) {
                return Err("公网探测目标无效");
            }
        }
        Ok(rules)
    }
}

fn token(value: &str) -> bool {
    (1..=64).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

impl PortalLogin {
    fn valid(&self, expected_prefix: &str) -> bool {
        let mut segments = self.path.strip_prefix('/').unwrap_or("").split('/');
        self.path.len() <= 128
            && segments.next() == Some(expected_prefix)
            && self.path.ends_with("/login")
            && segments.all(|segment| token(segment) && !matches!(segment, "." | ".."))
            && token(&self.callback)
            && token(&self.js_version)
            && matches!(self.terminal_type.as_str(), "1" | "2" | "3")
    }
}

fn valid_probe(spec: &PublicProbe) -> bool {
    let Ok(url) = Url::parse(&spec.url) else {
        return false;
    };
    if spec.url.len() > 300
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !matches!(url.scheme(), "http" | "https")
    {
        return false;
    }
    match url.host_str() {
        Some("connectivitycheck.gstatic.com" | "cp.cloudflare.com") => {
            url.scheme() == "https" && spec.expect == ProbeExpectation::NoContent
        }
        Some("captive.apple.com") => spec.expect == ProbeExpectation::Apple,
        Some("www.msftconnecttest.com" | "ipv6.msftconnecttest.com") => {
            spec.expect == ProbeExpectation::Microsoft
        }
        _ => false,
    }
}

static CURRENT: LazyLock<RwLock<Arc<NetworkRulesV1>>> = LazyLock::new(|| {
    RwLock::new(Arc::new(
        NetworkRulesV1::parse(BUILTIN.as_bytes()).expect("valid built-in network rules"),
    ))
});
static CACHE_PATH: OnceLock<PathBuf> = OnceLock::new();
tokio::task_local! {
    static CHECK_RULES: Arc<NetworkRulesV1>;
}

pub(crate) fn current() -> Arc<NetworkRulesV1> {
    CHECK_RULES
        .try_with(Arc::clone)
        .unwrap_or_else(|_| CURRENT.read().unwrap().clone())
}

pub(crate) async fn with_rules<T>(rules: Arc<NetworkRulesV1>, check: impl Future<Output = T>) -> T {
    CHECK_RULES.scope(rules, check).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Envelope {
    payload: String,
    signature: String,
}

fn verify(bytes: &[u8]) -> Result<NetworkRulesV1, &'static str> {
    if bytes.len() > MAX_BUNDLE {
        return Err("规则文件过大");
    }
    let bundle: Envelope = serde_json::from_slice(bytes).map_err(|_| "规则包无效")?;
    let payload = STANDARD
        .decode(bundle.payload)
        .map_err(|_| "规则载荷无效")?;
    let key = PublicKey::decode(PUBLIC_KEY).expect("valid network rules public key");
    let signature = Signature::decode(&bundle.signature).map_err(|_| "规则签名无效")?;
    key.verify(&payload, &signature, false)
        .map_err(|_| "规则签名无效")?;
    NetworkRulesV1::parse(&payload)
}

fn read_cache(path: &Path) -> Option<NetworkRulesV1> {
    let mut bytes = Vec::new();
    std::fs::File::open(path)
        .ok()?
        .take((MAX_BUNDLE + 1) as u64)
        .read_to_end(&mut bytes)
        .ok()?;
    verify(&bytes).ok()
}

fn write_cache(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(directory) = path.parent() {
        std::fs::create_dir_all(directory)?;
    }
    let temporary = path.with_extension("tmp");
    let mut file = std::fs::File::create(&temporary)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    std::fs::rename(temporary, path)
}

fn replace_from_download(
    installed: &RwLock<Arc<NetworkRulesV1>>,
    path: &Path,
    bytes: &[u8],
) -> Result<(), &'static str> {
    let candidate = verify(bytes)?;
    let mut current = installed.write().unwrap();
    if candidate.revision < current.revision {
        return Err("忽略旧规则");
    }
    if candidate.revision > current.revision {
        write_cache(path, bytes).map_err(|_| "规则缓存写入失败")?;
        *current = Arc::new(candidate);
    }
    Ok(())
}

pub(crate) fn initialize(directory: PathBuf) {
    CACHE_PATH.get_or_init(|| {
        let path = directory.join("network-rules-v1.json");
        if let Some(rules) = read_cache(&path) {
            let mut current = CURRENT.write().unwrap();
            if rules.revision > current.revision {
                *current = Arc::new(rules);
            }
        }
        let refresh_path = path.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                let delay = if refresh(&refresh_path).await.is_ok() {
                    REFRESH_INTERVAL
                } else {
                    RETRY_INTERVAL
                };
                tokio::time::sleep(delay).await;
            }
        });
        path
    });
}

async fn refresh(path: &Path) -> Result<(), &'static str> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .use_rustls_tls()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|_| "无法初始化规则下载")?;
    let response = client
        .get(SOURCE)
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| "规则下载失败")?;
    let mut chunks = response.bytes_stream();
    let mut bytes = Vec::new();
    while let Some(chunk) = chunks.next().await {
        let chunk = chunk.map_err(|_| "规则下载失败")?;
        if bytes.len() + chunk.len() > MAX_BUNDLE {
            return Err("规则文件过大");
        }
        bytes.extend_from_slice(&chunk);
    }
    replace_from_download(&CURRENT, path, &bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    const SIGNED: &[u8] = include_bytes!("../../rules/v1.bundle.json");

    #[test]
    fn only_the_published_bytes_pass_the_pinned_signature() {
        assert_eq!(verify(SIGNED).unwrap().revision, current().revision);
        let bundle: Envelope = serde_json::from_slice(SIGNED).unwrap();
        let changed = BUILTIN.replace("\"revision\": 1", "\"revision\": 2");
        let tampered = serde_json::to_vec(&serde_json::json!({
            "payload": STANDARD.encode(changed), "signature": bundle.signature,
        }))
        .unwrap();
        assert!(verify(&tampered).is_err());
        assert!(verify(&vec![b' '; MAX_BUNDLE + 1]).is_err());
    }

    #[test]
    fn secure_defaults_survive_an_unavailable_cache_and_invalid_rules() {
        assert!(read_cache(Path::new("/no-such-directory/network-rules-v1.json")).is_none());
        assert!(NetworkRulesV1::parse(
            BUILTIN
                .replace("cp.cloudflare.com", "example.test")
                .as_bytes()
        )
        .is_err());
        assert!(NetworkRulesV1::parse(
            BUILTIN
                .replace("/eportal/portal/login", "//example.test/login")
                .as_bytes()
        )
        .is_err());
        assert_eq!(current().probes.ipv6[0].host(), "ipv6.msftconnecttest.com");
    }

    #[test]
    fn a_signed_older_revision_cannot_replace_the_active_rules() {
        let mut installed = verify(SIGNED).unwrap();
        installed.revision += 1;
        let revision = installed.revision;
        let installed = RwLock::new(Arc::new(installed));
        let directory =
            std::env::temp_dir().join(format!("bjut-rules-regression-{}", std::process::id()));
        let file = directory.join("bundle.json");
        assert!(replace_from_download(&installed, &file, SIGNED).is_err());
        assert!(!file.exists());
        assert_eq!(installed.read().unwrap().revision, revision);
    }

    #[test]
    fn an_in_flight_check_uses_one_revision_across_awaits() {
        let builtin = current().revision;
        let mut rules = verify(SIGNED).unwrap();
        rules.revision += 1;
        let revision = rules.revision;
        rules.login.wifi.path = "/drcom/v2/login".into();
        tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(with_rules(Arc::new(rules), async {
                tokio::task::yield_now().await;
                assert_eq!(current().revision, revision);
                assert_eq!(current().login.wifi.path, "/drcom/v2/login");
            }));
        assert_eq!(current().revision, builtin);
    }
}
