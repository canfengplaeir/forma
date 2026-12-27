<#
.SYNOPSIS
  在 Windows 本机构建并签名 Forma 原生 Android APK（基于 Tauri v2）。
  支持通过环境变量 FORMA_KEYSTORE_PATH / FORMA_KEYSTORE_PASSWORD / FORMA_KEY_ALIAS 指定正式签名密钥库；
  未配置时自动在 $HOME\.forma\forma-local-release.jks 创建可复用的本机固定密钥库，避免覆盖安装签名冲突。
#>
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

if (-not $env:ANDROID_HOME) {
  Write-Host "[Forma Android] 未检测到环境变量 ANDROID_HOME。" -ForegroundColor Yellow
  Write-Host "请先安装 Android Studio（SDK + NDK）并配置 ANDROID_HOME 与 NDK_HOME，或推送代码到 GitHub 打 v* 标签让 GitHub Actions 云端自动打包并签名 APK。" -ForegroundColor Cyan
  exit 1
}

Write-Host "[1/5] 检查 Rust Android 编译目标..." -ForegroundColor Cyan
rustup target add aarch64-linux-android armv7-linux-androideabi

Write-Host "[2/5] 构建 Forma Web 生产包..." -ForegroundColor Cyan
npm run build --workspace=@forma/web

$androidGenDir = Join-Path $RepoRoot "apps\desktop\src-tauri\gen\android"
if (-not (Test-Path $androidGenDir)) {
  Write-Host "[3/5] 首次初始化 Tauri Android 工程..." -ForegroundColor Cyan
  npm run android:init --workspace=@forma/desktop
}

Write-Host "[3.5/5] 写入图标、版本号、IPv6/局域网 HTTP、相机与麦克风补丁..." -ForegroundColor Cyan
node scripts/patch-android-manifest.mjs

Write-Host "[4/5] 编译生成 Android Release APK..." -ForegroundColor Cyan
npm run build:android --workspace=@forma/desktop -- --apk --target aarch64

Write-Host "[5/5] 对齐并签名 APK（v1 + v2 + v3）..." -ForegroundColor Cyan
$buildToolsDir = Get-ChildItem (Join-Path $env:ANDROID_HOME "build-tools") -Directory | Sort-Object Name | Select-Object -Last 1
$zipalign = Join-Path $buildToolsDir.FullName "zipalign.exe"
$apksigner = Join-Path $buildToolsDir.FullName "apksigner.bat"

$apkOutDir = Join-Path $RepoRoot "apps\desktop\src-tauri\gen\android\app\build\outputs\apk"
$unsignedApk = Get-ChildItem $apkOutDir -Recurse -Filter "*arm64*release*.apk" | Select-Object -First 1
if (-not $unsignedApk) {
  $unsignedApk = Get-ChildItem $apkOutDir -Recurse -Filter "*release*.apk" | Select-Object -First 1
}
if (-not $unsignedApk) {
  throw "未在 $apkOutDir 找到构建产出的 Release APK"
}

$ksPath = $env:FORMA_KEYSTORE_PATH
$ksPass = if ($env:FORMA_KEYSTORE_PASSWORD) { $env:FORMA_KEYSTORE_PASSWORD } else { "forma-local-sign-2026" }
$ksAlias = if ($env:FORMA_KEY_ALIAS) { $env:FORMA_KEY_ALIAS } else { "forma-release" }

if (-not $ksPath) {
  $localDir = Join-Path $HOME ".forma"
  New-Item -ItemType Directory -Force -Path $localDir | Out-Null
  $ksPath = Join-Path $localDir "forma-local-release.jks"
  if (-not (Test-Path $ksPath)) {
    Write-Host "首次构建，正在生成可复用的本机固定签名密钥库：$ksPath" -ForegroundColor Yellow
    keytool -genkeypair -v -keystore $ksPath -storetype PKCS12 -alias $ksAlias `
      -keyalg RSA -keysize 2048 -validity 10000 `
      -storepass $ksPass -keypass $ksPass `
      -dname "CN=Forma Local,OU=Mobile,O=Forma,L=Local,ST=Local,C=CN"
  }
}

$alignedApk = Join-Path $env:TEMP "forma-local-aligned.apk"
$signedApk = Join-Path $apkOutDir "Forma-android-arm64-signed.apk"
& $zipalign -f -p 4 $unsignedApk.FullName $alignedApk
& $apksigner sign --ks $ksPath --ks-key-alias $ksAlias `
  --ks-pass "pass:$ksPass" --key-pass "pass:$ksPass" `
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true `
  --out $signedApk $alignedApk
& $apksigner verify --verbose --print-certs $signedApk
Remove-Item -Force $alignedApk -ErrorAction SilentlyContinue

Write-Host "`n✅ 已完成构建、对齐与签名校验：$signedApk" -ForegroundColor Green
