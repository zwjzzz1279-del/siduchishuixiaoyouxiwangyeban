#Requires -Version 5.1
<#
.SYNOPSIS
    打包可部署的静态站点到 dist/ 目录。

.DESCRIPTION
    本游戏是零构建的纯静态项目，根目录的 index.html 就是成品。
    但根目录还混着 .git / docs / tests / scripts 等与运行无关的内容，
    直接上传既慢又可能触发大小限制。

    本脚本只复制运行必需的三个部分：
        index.html
        styles/
        src/
    复制后 dist/ 内 index.html 位于根目录，可直接拖到 EdgeOne Pages 等平台部署。

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\build-dist.ps1
#>
[CmdletBinding()]
param(
    [string]$OutDir
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root 'dist' }

# 必须存在的运行所需文件
$required = @(
    'index.html',
    'styles/main.css',
    'styles/game.css',
    'src/main.js'
)

Write-Host "打包目录：$OutDir" -ForegroundColor Cyan

# 1. 清空旧产物（只删 dist 内部，避免误删）
if (Test-Path $OutDir) {
    $resolved = (Resolve-Path $OutDir).Path
    if ($resolved -eq $root -or $resolved -eq (Split-Path -Parent $root)) {
        throw "输出目录解析异常，已中止：$resolved"
    }
    Get-ChildItem -LiteralPath $resolved -Force |
        Remove-Item -Recurse -Force
    Write-Host "  已清空旧 dist" -ForegroundColor DarkGray
}
else {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

# 2. 校验源文件完整
$missing = @()
foreach ($f in $required) {
    if (-not (Test-Path (Join-Path $root $f))) { $missing += $f }
}
if ($missing.Count) {
    throw "缺少必需文件，无法打包：`n  " + ($missing -join "`n  ")
}

# 3. 复制
Copy-Item (Join-Path $root 'index.html') $OutDir -Force
Copy-Item (Join-Path $root 'styles')   $OutDir -Recurse -Force
Copy-Item (Join-Path $root 'src')      $OutDir -Recurse -Force

# 4. 统计
$files = Get-ChildItem -LiteralPath $OutDir -Recurse -File
$size = ($files | Measure-Object Length -Sum).Sum

Write-Host ""
Write-Host "打包完成" -ForegroundColor Green
Write-Host ("  文件数：{0}" -f $files.Count)
Write-Host ("  总大小：{0:N1} KB" -f ($size / 1KB))

Write-Host ""
Write-Host "部署方式：把整个 dist 文件夹拖进 EdgeOne Pages Drop 即可。" -ForegroundColor Cyan
Write-Host "  （index.html 已在 dist 根目录，满足平台要求）" -ForegroundColor DarkGray
