$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Node = (Get-Command node -ErrorAction Stop).Source
$RunHost = Join-Path $Root "run_host.cmd"
$ManifestPath = Join-Path $Root "com.codex.right_click_screenshot.json"
$ExtensionId = "lililcpiddogamomofhpbbhedandicbb"
$HostName = "com.codex.right_click_screenshot"

$RunHostContent = @"
@echo off
"$Node" "%~dp0save_screenshot.js"
"@

Set-Content -LiteralPath $RunHost -Value $RunHostContent -Encoding ASCII

$Manifest = [ordered]@{
  name = $HostName
  description = "Saves selected Chrome screenshots to the Windows Pictures Screenshots folder."
  path = $RunHost
  type = "stdio"
  allowed_origins = @("chrome-extension://$ExtensionId/")
}

$Manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $ManifestPath -Encoding ASCII

$RegistryPath = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName"
New-Item -Path $RegistryPath -Force | Out-Null
Set-Item -Path $RegistryPath -Value $ManifestPath

Write-Host "Installed native messaging host:"
Write-Host $ManifestPath
Write-Host ""
Write-Host "Reload the extension in chrome://extensions/ before testing Save."
