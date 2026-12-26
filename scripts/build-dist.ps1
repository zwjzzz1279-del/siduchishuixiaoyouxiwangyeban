#Requires -Version 5.1
<#
.SYNOPSIS
    打包可部署的静态站点到 dist/ 目录（Windows 包装）。

.DESCRIPTION
    真正的打包逻辑在 scripts/build-dist.js，本脚本只是 Windows 下的便捷入口，
    保证「本地手动打包」和「Netlify 自动构建」用的是同一套规则，不会各改各的。

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\build-dist.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\build-dist.ps1 -OutDir .\dist-test
#>
[CmdletBinding()]
param(
    [string]$OutDir
)

$ErrorActionPreference = 'Stop'

$js = Join-Path $PSScriptRoot 'build-dist.js'
if (-not (Test-Path $js)) { throw "找不到打包脚本：$js" }

if ($OutDir) {
    node $js --out $OutDir
} else {
    node $js
}

if ($LASTEXITCODE -ne 0) { throw "打包失败（node 退出码 $LASTEXITCODE）" }
