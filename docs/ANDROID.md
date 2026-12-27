# Forma Android 使用与原生 APK 构建指南

Forma 在安卓端提供两种同样流畅的使用方式，数据通过自建服务（IPv6/云服）、Git 或 WebDAV 实时双向同步：

1. **零门槛安卓 PWA（推荐立即上手）**：手机浏览器打开你的 Forma 服务地址，一键「添加到主屏幕」，支持离线打开、全屏沉浸、后置摄像头拍题、语音输入、左右滑卡复习与桌面向导快捷方式。
2. **原生安卓 APK（基于 Tauri v2 + Rust）**：完整打包进安卓应用，具备定制雕塑感自适应图标（Adaptive Icon）、原生系统通知、原生文件存储、`ACTION_SEND` 系统分享接收与现代安卓网络配置。

---

## 方式一：安卓手机 10 秒连接电脑（二维码配对 + PWA）

1. 在 Windows 电脑启动 Forma 服务端（支持公网 IPv6 直连或云服务器 Docker）：
   ```powershell
   # 家用电脑开启 IPv6 双栈服务（默认监听 [::]:8787）
   .\scripts\start-ipv6.ps1
   ```
2. 在电脑版 Forma 进入 **设置 → 手机端**，选择你的 IPv6 / 局域网 / 云服地址，页面会自动生成配对二维码。
3. 用安卓手机（Chrome / Edge / 夸克等）扫描二维码，Forma 会自动写入服务地址、鉴权 Token 并立刻拉取你的全部对话、闪卡和工作台状态。
4. 点击侧栏或设置页中的 **「安装 Forma 到主屏幕」**，即可获得近似原生 App 的全屏体验。

---

## 方式二：GitHub Actions 云端自动构建安卓 APK（免装 Android Studio）

本仓库已内置完整的云端发版流水线 [`.github/workflows/release.yml`](../.github/workflows/release.yml)：

1. 将代码推送到你自己的 GitHub 仓库。
2. 打一个以 `v` 开头的版本标签并推送：
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. 打开 GitHub 仓库的 **Actions** 页面，等待 `Release (Windows + Android)` 自动完成：
   - **Windows**：输出 `.exe` / `.msi` 安装包
   - **Android**：自动安装 SDK/NDK、执行 `scripts/patch-android-manifest.mjs` 写入定制自适应图标、递增 `versionCode` 与 IPv6 HTTP / 相机 / 通知 / 系统分享权限，使用 GitHub Secrets 中持久化的正式发布密钥库（`ANDROID_KEYSTORE_BASE64`）进行 **v1 + v2 + v3 签名并通过 `apksigner verify` 强制校验**，输出可覆盖升级的 `Forma-android-arm64.apk` 及 `.sha256` 校验文件。
4. 在 GitHub **Releases** 页面直接下载 APK 安装到安卓手机即可。

> **关于旧版本覆盖升级提示**：`v1.2.0` 起已启用永久固定的正式签名密钥库（SHA-256 指纹固定）与递增 `versionCode`。如果你此前装过 `v1.1.0` 及更早的临时 CI 签名版，**只需最后一次卸载旧版再装 `v1.2.0`**（卸载前请先导出备份或开启云同步）；从 `v1.2.0` 往后的每一个新版本都可以直接无损覆盖升级，不再出现签名冲突！

---

## 方式三：在 Windows 本机编译原生 Android APK

如果你想在本机直接调试或编译 APK：

### 1. 环境准备
- Node.js 20+ 与 Rust (`rustup`)
- 安装 **Android Studio**，并在 SDK Manager 中勾选：
  - Android SDK Platform (API 34/35)
  - Android SDK Build-Tools
  - NDK (Side by side)
- 配置系统环境变量：
  ```powershell
  $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
  $env:NDK_HOME = "$env:ANDROID_HOME\ndk\<你的NDK版本号>"
  ```

### 2. 一键构建 APK
在仓库根目录运行：
```powershell
.\scripts\build-android.ps1
```
脚本会自动：
1. 安装 `aarch64-linux-android` 与 `armv7-linux-androideabi` Rust 目标
2. 构建 `@forma/web` 前端生产资源
3. 初始化 Tauri v2 Android 工程（`apps/desktop/src-tauri/gen/android`）
4. 执行 `scripts/patch-android-manifest.mjs`，自动生成 `res/xml/network_security_config.xml` 并补齐 IPv6 明文连接、相机、麦克风、通知、`adjustResize` 键盘适配与 `ACTION_SEND` 分享菜单
5. 输出 APK 至 `apps/desktop/src-tauri/gen/android/app/build/outputs/apk/`

---

## 安卓端专属操作技巧

- **边缘右滑**：从屏幕最左侧边缘向右滑动快速拉出侧边栏。
- **返回键分层**：按安卓实体/手势返回键时，会优先关闭命令面板、收起抽屉、返回主对话页，避免误触退出。
- **单手快捷入口**：新建对话页提供「拍照识题 / 语音速记 / 今日复习」三键直达。
- **闪卡滑动评分**：在复习中心，点击翻转卡片，**向右滑动 = 记得**、**向左滑动 = 忘了**。
- **系统分享直达 Forma**：在任意浏览器、阅读器或笔记 App 选中文字/链接点「分享 → Forma」，打开后自动预填到对话框待分析。
