const RELEASES: &str = "https://github.com/key-zhzr/BJUT-Auto-Login/releases";

const USER_AGENT: &str = concat!("BJUT-Auto-Login/", env!("CARGO_PKG_VERSION"));
pub(crate) const MANIFEST_ACCEPT: &str = "application/json, */*;q=0.8";

// The desktop updater reads the manifest again before verifying the package.
// Match the catalogue request even though the plugin builds its own client.
#[cfg(desktop)]
pub(crate) fn desktop_updater(
    app: &tauri::AppHandle,
    url: &str,
) -> Result<tauri_plugin_updater::UpdaterBuilder, String> {
    use tauri_plugin_updater::UpdaterExt;
    let endpoint = reqwest::Url::parse(url).map_err(|error| error.to_string())?;
    if !crate::is_official_github_release_download(&endpoint)
        || !endpoint.path().ends_with("/latest.json")
    {
        return Err("拒绝使用非官方签名更新清单".to_string());
    }
    app.updater_builder()
        .timeout(std::time::Duration::from_secs(12))
        .configure_client(|client| client.https_only(true).user_agent(USER_AGENT))
        .endpoints(vec![endpoint])
        .and_then(|builder| builder.header("cache-control", "no-cache"))
        .and_then(|builder| builder.header("referer", RELEASES))
        .and_then(|builder| builder.header("accept", MANIFEST_ACCEPT))
        .map_err(|error| error.to_string())
}

// Use anonymous HTTPS requests. GitHub redirects release downloads to a CDN
// with short-lived query parameters. Never cache or log those signed URLs.
pub(crate) fn github_client() -> Result<reqwest::Client, String> {
    use reqwest::header::{HeaderMap, HeaderValue, ACCEPT_LANGUAGE, CACHE_CONTROL};
    let mut headers = HeaderMap::new();
    headers.insert(
        ACCEPT_LANGUAGE,
        HeaderValue::from_static("zh-CN,zh;q=0.9,en;q=0.8"),
    );
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    reqwest::Client::builder()
        .https_only(true)
        .use_rustls_tls()
        .user_agent(USER_AGENT)
        .default_headers(headers)
        .connect_timeout(std::time::Duration::from_secs(6))
        .read_timeout(std::time::Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() < 6
                && url.scheme() == "https"
                && url.username().is_empty()
                && url.password().is_none()
                && url.port().is_none()
                && matches!(
                    url.host_str(),
                    Some(
                        "github.com"
                            | "release-assets.githubusercontent.com"
                            | "objects.githubusercontent.com"
                    )
                )
            {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .map_err(crate::redact_request_error)
}

pub(crate) async fn get_response(
    client: &reqwest::Client,
    url: &str,
    accept: &'static str,
) -> reqwest::Result<reqwest::Response> {
    let send = || {
        client
            .get(url)
            .header(reqwest::header::ACCEPT, accept)
            .header(reqwest::header::REFERER, RELEASES)
            .send()
    };
    let first = send().await;
    let retry = match &first {
        Err(error) => error.is_connect() || error.is_timeout() || error.is_request(),
        Ok(response) => matches!(response.status().as_u16(), 408 | 502 | 503 | 504),
    };
    if !retry {
        return first;
    }
    drop(first);
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    send().await
}

pub(crate) async fn get_metadata(
    url: &str,
    accept: &'static str,
    label: &str,
    limit: usize,
) -> Result<Vec<u8>, String> {
    let client = github_client()?;
    let failure = |error| {
        format!(
            "GitHub {label}连接失败，{}",
            crate::redact_request_error(error)
        )
    };
    tokio::time::timeout(std::time::Duration::from_secs(12), async {
        let mut response = get_response(&client, url, accept).await.map_err(failure)?;
        if !response.status().is_success() {
            return Err(format!(
                "GitHub {label} HTTP {}",
                response.status().as_u16()
            ));
        }
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(failure)? {
            if body.len() + chunk.len() > limit {
                return Err(format!("GitHub {label}超出大小限制"));
            }
            body.extend_from_slice(&chunk);
        }
        Ok(body)
    })
    .await
    .map_err(|_| format!("GitHub {label}超时"))?
}

pub(crate) fn release_tags(source: &str, marker: &str) -> Vec<String> {
    let mut tags = Vec::new();
    for candidate in source.split(marker).skip(1) {
        let Some((tag, _)) = candidate.split_once('"') else {
            continue;
        };
        if tag.starts_with('v')
            && crate::valid_update_manifest_version(tag)
            && !tags.iter().any(|existing| existing == tag)
        {
            tags.push(tag.to_string());
            if tags.len() == 10 {
                break;
            }
        }
    }
    tags
}

pub(crate) async fn published_tags() -> Result<Vec<String>, String> {
    if let Ok(page) = get_metadata(
        RELEASES,
        "text/html,application/xhtml+xml",
        "发布页",
        2 * 1024 * 1024,
    )
    .await
    {
        // Only release cards count. Notes may contain links to unrelated versions.
        let tags = release_tags(
            &String::from_utf8_lossy(&page),
            "data-release-anchor=\"release-",
        );
        if !tags.is_empty() {
            return Ok(tags);
        }
    }
    let atom = get_metadata(
        &format!("{RELEASES}.atom"),
        "application/atom+xml,application/xml",
        "发布订阅",
        2 * 1024 * 1024,
    )
    .await?;
    let tags = crate::official_release_tags_from_atom(&String::from_utf8_lossy(&atom));
    if tags.is_empty() {
        return Err("GitHub 发布页和订阅均未提供有效标签".into());
    }
    Ok(tags)
}

pub(crate) fn build_timestamp() -> u64 {
    env!("BJUT_BUILD_TIMESTAMP")
        .parse()
        .expect("build script provides a valid timestamp")
}

#[cfg(any(desktop, test))]
pub(crate) fn is_newer_release(
    version_order: std::cmp::Ordering,
    installed_timestamp: u64,
    remote_timestamp: Option<u64>,
) -> bool {
    version_order.is_lt()
        || (version_order.is_eq()
            && remote_timestamp
                .is_some_and(|stamp| stamp > installed_timestamp && stamp <= 253_402_300_799))
}

fn content_size(status: reqwest::StatusCode, headers: &reqwest::header::HeaderMap) -> Option<u64> {
    let value = if status == reqwest::StatusCode::PARTIAL_CONTENT {
        let range = headers.get(reqwest::header::CONTENT_RANGE)?.to_str().ok()?;
        range.strip_prefix("bytes ")?.rsplit_once('/')?.1
    } else if status.is_success() {
        headers
            .get(reqwest::header::CONTENT_LENGTH)?
            .to_str()
            .ok()?
    } else {
        return None;
    };
    value
        .parse::<u64>()
        .ok()
        .filter(|size| *size > 0 && *size <= 9_007_199_254_740_991)
}

pub(crate) async fn asset_size(url: String) -> Result<Option<u64>, String> {
    let url = reqwest::Url::parse(&url).map_err(|_| "下载地址无效")?;
    if !crate::is_official_github_release_download(&url) {
        return Err("仅支持本项目的官方发布文件".to_string());
    }
    let client = github_client()?;
    Ok(
        tokio::time::timeout(std::time::Duration::from_secs(3), async {
            if let Ok(response) = client.head(url.clone()).send().await {
                if let Some(size) = content_size(response.status(), response.headers()) {
                    return Some(size);
                }
            }
            // A one-byte range is a metadata fallback for CDNs that reject HEAD.
            // Drop the response after its headers, even if the server ignores Range.
            let response = client
                .get(url)
                .header(reqwest::header::RANGE, "bytes=0-0")
                .send()
                .await
                .ok()?;
            content_size(response.status(), response.headers())
        })
        .await
        .ok()
        .flatten(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires public GitHub access; checks the live release page without installing"]
    fn live_release_page_and_manifest() {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(async {
                let page = get_metadata(
                    RELEASES,
                    "text/html,application/xhtml+xml",
                    "发布页",
                    2 * 1024 * 1024,
                )
                .await
                .unwrap();
                let tags = release_tags(
                    &String::from_utf8_lossy(&page),
                    "data-release-anchor=\"release-",
                );
                let tag = tags.first().expect("missing GitHub release cards");
                let url = format!("{RELEASES}/download/{tag}/latest.json");
                let body = get_metadata(&url, MANIFEST_ACCEPT, "清单", 512 * 1024)
                    .await
                    .unwrap();
                let manifest: serde_json::Value = serde_json::from_slice(&body).unwrap();
                let version = manifest["version"].as_str().unwrap();
                assert!(crate::valid_update_manifest_version(version));
                if let Some(actual) = manifest["release_tag"].as_str() {
                    assert_eq!(actual, tag);
                }
                let assets = manifest["assets"].as_array().unwrap();
                assert!(!assets.is_empty());
                eprintln!(
                    "{} tags, latest {tag}, version {version}, {} assets",
                    tags.len(),
                    assets.len()
                );
            });
    }

    #[test]
    fn release_cards_ignore_links_in_notes_and_invalid_tags() {
        let page = r#"<section data-release-anchor="release-v0.1.6-pre.229.1">
            <a href="/key-zhzr/BJUT-Auto-Login/releases/tag/v9.9.9">notes</a>
            <section data-release-anchor="release-v0.1.6-pre.229.1">
            <section data-release-anchor="release-v../example">
            <section data-release-anchor="release-v0.1.5">"#;
        assert_eq!(
            release_tags(page, "data-release-anchor=\"release-"),
            ["v0.1.6-pre.229.1", "v0.1.5"]
        );
    }
    #[test]
    fn only_newer_builds_can_update_the_same_version() {
        use std::cmp::Ordering::{Equal, Greater, Less};
        let installed = 1_794_931_200;
        assert!(build_timestamp() > 0);
        assert!(is_newer_release(Less, installed, None));
        assert!(is_newer_release(Less, installed, Some(installed - 1)));
        assert!(is_newer_release(Equal, installed, Some(installed + 1)));
        assert!(!is_newer_release(Equal, installed, Some(installed)));
        assert!(!is_newer_release(Equal, installed, Some(installed - 1)));
        assert!(!is_newer_release(Equal, installed, None));
        assert!(!is_newer_release(Equal, installed, Some(u64::MAX)));
        assert!(!is_newer_release(Greater, installed, Some(installed + 1)));
    }

    #[test]
    fn range_metadata_reports_the_full_file_not_the_one_byte_response() {
        use reqwest::{header::*, StatusCode};
        let mut headers = HeaderMap::new();
        headers.insert(CONTENT_LENGTH, HeaderValue::from_static("1"));
        headers.insert(
            CONTENT_RANGE,
            HeaderValue::from_static("bytes 0-0/12345678"),
        );
        assert_eq!(
            content_size(StatusCode::PARTIAL_CONTENT, &headers),
            Some(12_345_678)
        );
        headers.insert(CONTENT_RANGE, HeaderValue::from_static("bytes 0-0/*"));
        assert_eq!(content_size(StatusCode::PARTIAL_CONTENT, &headers), None);
        headers.insert(CONTENT_LENGTH, HeaderValue::from_static("10485760"));
        assert_eq!(content_size(StatusCode::OK, &headers), Some(10_485_760));
        assert_eq!(content_size(StatusCode::FORBIDDEN, &headers), None);
    }
}
