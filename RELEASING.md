# 发布与签名

桌面端自动更新使用 Tauri Updater 的 minisign 签名。应用内置的公钥位于
`src-tauri/tauri.conf.json`，对应私钥不会进入 Git。

首次配置当前仓库时：

1. 将本机 `src-tauri/.keys/updater.key` 备份到密码管理器或离线介质。丢失私钥后，已安装版本将无法再信任新的更新。
2. 把私钥完整内容保存为 GitHub Actions Secret `TAURI_SIGNING_PRIVATE_KEY`。
3. 当前私钥无口令，`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 可留空；若以后轮换为有口令私钥，需要同时设置该 Secret。
4. Android APK 继续使用 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_PASSWORD` 签名。Android 系统只允许相同证书签名的 APK 覆盖安装。

在 Actions 手动运行 `Release Multi-Platform App` 时，可勾选 macOS、Windows、Linux 和 Android。默认生成所选平台的 Pre-release 草稿，标签格式为 `v<App版本>-pre.<运行编号>.<尝试次数>`。正式发布需要全选并使用正式 App 版本。启用「仅生成 GitHub Actions 安装包」时，产物留在 Actions。推送与 App 版本一致的 `v*` 标签会构建全平台。

工作流检查所选平台的安装包及桌面更新签名，并生成 `latest.json`。清单分别记录 App 版本、发布标签和编译时间。Android 包由 Android 包管理器验证签名。

不要提交以下文件：

- `src-tauri/.keys/`
- Android keystore、导出的 Base64 keystore
- 任意签名密码或 GitHub Actions Secret

## 校园网络规则

修改 `rules/v1.json` 时递增 `revision`。用独立的规则签名私钥运行 `python3 scripts/sign-network-rules.py --key /私有目录/network-rules-signing.pem`，再与生成的 `rules/v1.bundle.json` 一起提交到 `main`。签名脚本需要支持 Ed25519 的 OpenSSL。App 使用 `rules/v1.pub` 验签，私钥保存在仓库外。回滚时用更大的修订号重新签发所需规则。
