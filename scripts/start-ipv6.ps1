<#
.SYNOPSIS
  在 Windows 本机以 IPv6/IPv4 双栈模式一键启动 Forma Server，方便安卓手机直连。
.EXAMPLE
  .\scripts\start-ipv6.ps1 -Port 8787 -AuthToken "my-secret-token"
#>
param(
  [int]$Port = 8787,
  [string]$AuthToken = $env:FORMA_AUTH_TOKEN,
  [string]$DeepSeekKey = $env:DEEPSEEK_API_KEY
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

if (-not (Test-Path "apps\web\dist\index.html") -or -not (Test-Path "apps\server\dist\index.js")) {
  Write-Host "[Forma] 首次运行正在构建生产包..." -ForegroundColor Cyan
  npm run build
}

if (-not $AuthToken) {
  $bytes = New-Object byte[] 18
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
  $AuthToken = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
  Write-Host "[Forma] 未指定 AuthToken，已自动生成本次访问令牌：" -ForegroundColor Yellow
  Write-Host "        $AuthToken" -ForegroundColor Green
}

$env:FORMA_HOST = "::"
$env:FORMA_PORT = "$Port"
$env:FORMA_AUTH_TOKEN = $AuthToken
if ($DeepSeekKey) {
  $env:DEEPSEEK_API_KEY = $DeepSeekKey
}

Write-Host ""
Write-Host "[Forma] 提示：若安卓手机通过公网 IPv6 无法访问，请在管理员 PowerShell 中放行端口：" -ForegroundColor DarkGray
Write-Host "        New-NetFirewallRule -DisplayName 'Forma IPv6' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow" -ForegroundColor DarkGray
Write-Host ""

node apps\server\dist\index.js
