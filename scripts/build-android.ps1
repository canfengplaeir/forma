<#
.SYNOPSIS
  在 Windows 本机构建 Forma 原生 Android APK（基于 Tauri v2）。
#>
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

if (-not $env:ANDROID_HOME) {
  Write-Host "[Forma Android] 未检测到环境变量 ANDROID_HOME。" -ForegroundColor Yellow
  Write-Host "请先安装 Android Studio（SDK + NDK）并配置 ANDROID_HOME 与 NDK_HOME，或推送代码到 GitHub 打 v* 标签让 GitHub Actions 云端自动打包 APK。" -ForegroundColor Cyan
  exit 1
}

Write-Host "[1/4] 检查 Rust Android 编译目标..." -ForegroundColor Cyan
rustup target add aarch64-linux-android armv7-linux-androideabi

Write-Host "[2/4] 构建 Forma Web 生产包..." -ForegroundColor Cyan
npm run build --workspace=@forma/web

$androidGenDir = Join-Path $RepoRoot "apps\desktop\src-tauri\gen\android"
if (-not (Test-Path $androidGenDir)) {
  Write-Host "[3/4] 首次初始化 Tauri Android 工程..." -ForegroundColor Cyan
  npm run android:init --workspace=@forma/desktop
}

Write-Host "[3.5/4] 写入 IPv6/局域网 HTTP、相机与麦克风权限补丁..." -ForegroundColor Cyan
node scripts/patch-android-manifest.mjs

Write-Host "[4/4] 编译生成 Android APK..." -ForegroundColor Cyan
npm run build:android --workspace=@forma/desktop -- --apk

Write-Host "`n✅ APK 构建完成，请查看：apps\desktop\src-tauri\gen\android\app\build\outputs\apk\" -ForegroundColor Green
