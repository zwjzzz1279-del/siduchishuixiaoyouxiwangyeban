#Requires -Version 7.0
<#
.SYNOPSIS
    一键把本地仓库配置成「Gitee 多人协作 + 成员改代码必须申请（PR 评审）」的仓库。

.DESCRIPTION
    按顺序完成：
      1. 校验私人令牌，取得当前登录用户名
      2. 创建仓库（已存在则跳过）
      3. 把 5 名成员加入仓库（push 权限）
      4. 把主分支设为保护分支 + 评审模式：仅管理员可推送、仅管理员可合并
         成员向主分支推送时，Gitee 会自动转成 Pull Request = "提交申请"
      5. 设置代码审查：最少 1 人评审通过才允许合并
      6. 绑定 origin 并推送本地代码
    全部步骤可重复执行（幂等），失败会给出原因，不会中断后续步骤以外的内容。

.PARAMETER ConfigPath
    配置文件路径，默认仓库根目录下 gitee.config.json（由 gitee.config.example.json 复制）

.PARAMETER Token
    Gitee 私人令牌，默认取环境变量 $env:GITEE_TOKEN；都没有则交互式输入。
    令牌需要勾选权限：user_info、projects、pull_requests。

.EXAMPLE
    $env:GITEE_TOKEN = '你的令牌'
    pwsh -File .\scripts\setup-gitee.ps1

.EXAMPLE
    pwsh -File .\scripts\setup-gitee.ps1 -DryRun      # 只打印计划，不做任何修改

.NOTES
    令牌只保存在内存中，不会写入磁盘、不会写进 git remote。
#>
[CmdletBinding()]
param(
    [string]$ConfigPath,
    [string]$Token = $env:GITEE_TOKEN,
    [switch]$SkipMembers,
    [switch]$SkipProtection,
    [switch]$SkipPush,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$ApiBase  = 'https://gitee.com/api/v5'
$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not $ConfigPath) { $ConfigPath = Join-Path $RepoRoot 'gitee.config.json' }

# ---------------------------------------------------------------- 输出辅助
function Write-Step { param([string]$Message) Write-Host "`n=== $Message ===" -ForegroundColor Cyan }
function Write-Ok   { param([string]$Message) Write-Host "  [OK]   $Message" -ForegroundColor Green }
function Write-Warn { param([string]$Message) Write-Host "  [WARN] $Message" -ForegroundColor Yellow }
function Write-Err  { param([string]$Message) Write-Host "  [FAIL] $Message" -ForegroundColor Red }
function Mask { param([string]$Text) if ($Token) { $Text -replace [regex]::Escape($Token), '***' } else { $Text } }

# ---------------------------------------------------------------- 配置
if (-not (Test-Path $ConfigPath)) {
    throw "找不到配置文件：$ConfigPath`n请先复制 gitee.config.example.json 为 gitee.config.json 并填写。"
}
$cfg = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($cfg.repo)) { throw '配置文件里 repo（仓库名）不能为空' }
if ([string]::IsNullOrWhiteSpace($Token)) {
    $secure = Read-Host -AsSecureString ' 请输入 Gitee 私人令牌（输入内容不显示）'
    $Token  = [System.Net.NetworkCredential]::new('', $secure).Password.Trim()
}
if ([string]::IsNullOrWhiteSpace($Token)) { throw '未提供 Gitee 私人令牌' }

$state = [ordered]@{
    Repo       = $false
    Members    = 0
    Protection = $false
    Review     = 'unknown'
    Push       = 'skipped'
}

# ---------------------------------------------------------------- API 封装
function Invoke-Gitee {
    param(
        [Parameter(Mandatory)][ValidateSet('GET', 'POST', 'PUT', 'PATCH', 'DELETE')][string]$Method,
        [Parameter(Mandatory)][string]$Path,
        [hashtable]$Body,
        [hashtable]$Query
    )
    $q = [ordered]@{ access_token = $Token }
    if ($Query) { foreach ($k in $Query.Keys) { $q[$k] = $Query[$k] } }
    $qs  = ($q.GetEnumerator() | ForEach-Object { '{0}={1}' -f $_.Key, [uri]::EscapeDataString([string]$_.Value) }) -join '&'
    $uri = "$ApiBase$Path`?$qs"

    $params = @{ Method = $Method; Uri = $uri; SkipHttpErrorCheck = $true; TimeoutSec = 60 }
    if ($Body) { $params.Body = $Body }

    if ($DryRun) {
        return [pscustomobject]@{ Status = 0; Ok = $true; Data = $null; Raw = '(dry-run)'; DryRun = $true }
    }

    $response = Invoke-WebRequest @params
    $data = $null
    if ($response.Content) { try { $data = $response.Content | ConvertFrom-Json } catch { } }
    [pscustomobject]@{
        Status = [int]$response.StatusCode
        Ok     = ([int]$response.StatusCode -ge 200 -and [int]$response.StatusCode -lt 300)
        Data   = $data
        Raw    = Mask ([string]$response.Content)
        DryRun = $false
    }
}

function Get-ApiError {
    param($Result)
    if ($Result.Data -and $Result.Data.message) { return "HTTP $($Result.Status): $($Result.Data.message)" }
    $text = ([string]$Result.Raw).Trim()
    if ($text.Length -gt 200) { $text = $text.Substring(0, 200) + '...' }
    return "HTTP $($Result.Status): $text"
}

# ================================================================ 1. 校验令牌
Write-Step '1/6 校验 Gitee 私人令牌'
$who = Invoke-Gitee -Method GET -Path '/user'
if ($DryRun) { Write-Warn 'DryRun 模式，跳过真实校验' }
elseif (-not $who.Ok) {
    throw "令牌无效或权限不足 -> $(Get-ApiError $who)`n请到 Gitee「设置 → 私人令牌」重新生成，勾选 user_info、projects、pull_requests。"
}

$owner = if ($cfg.owner) { $cfg.owner } else { $who.Data.login }
$repo  = $cfg.repo
$full  = "$owner/$repo"
Write-Ok "登录用户：$(if ($DryRun) { '(dry-run)' } else { $who.Data.login })"
Write-Ok "目标仓库：$full"

# ================================================================ 2. 创建仓库
Write-Step "2/6 创建仓库 $full"
$existing = Invoke-Gitee -Method GET -Path "/repos/$full"

if ($existing.Ok) {
    Write-Warn '仓库已存在，跳过创建'
    $state.Repo = $true
}
elseif ($existing.Status -ne 404) {
    Write-Err "查询仓库失败 -> $(Get-ApiError $existing)"
}
else {
    $body = @{
        name        = $repo
        path        = $repo
        description = $cfg.description
        private     = ([string]([bool]$cfg.private)).ToLower()
        has_issues  = 'true'
        has_wiki    = ([string]([bool]$cfg.has_wiki)).ToLower()
        auto_init   = 'false'   # 不要初始化：直接推本地首个提交，避免无关历史冲突
    }
    $created = Invoke-Gitee -Method POST -Path '/user/repos' -Body $body
    if ($created.Ok -or $created.DryRun) {
        Write-Ok "仓库已创建：https://gitee.com/$full"
        $state.Repo = $true
    }
    elseif ($created.Status -eq 400 -or $created.Status -eq 409) {
        Write-Warn "创建返回 $(Get-ApiError $created)；若仓库已存在可忽略"
        $state.Repo = $true
    }
    else {
        Write-Err "创建仓库失败 -> $(Get-ApiError $created)"
    }
}

$defaultBranch = if ($cfg.defaultBranch) { $cfg.defaultBranch } else { 'master' }

# ================================================================ 3. 添加成员
Write-Step "3/6 添加成员（含管理员共 6 人）"
if ($SkipMembers) {
    Write-Warn '已指定 -SkipMembers，跳过'
}
elseif (-not $cfg.members -or $cfg.members.Count -eq 0) {
    Write-Warn '配置里没有 members，跳过'
}
else {
    $i = 0
    foreach ($m in $cfg.members) {
        $i++
        $username   = ([string]$m.username).Trim()
        $permission = if ($m.permission) { [string]$m.permission } else { 'push' }
        $label      = if ($m.name) { "$($m.name)($username)" } else { $username }

        if ([string]::IsNullOrWhiteSpace($username) -or $username -match 'member\d') {
            Write-Err "$label -> 用户名还是占位符，请改成真实 Gitee 用户名"
            continue
        }
        if ($username -eq $owner) {
            Write-Warn "$label 就是仓库所有者（管理员），无需添加"
            continue
        }

        $r = Invoke-Gitee -Method PUT -Path "/repos/$full/collaborators/$([uri]::EscapeDataString($username))" `
                          -Body @{ permission = $permission }
        if ($r.Ok -or $r.DryRun) {
            Write-Ok "$label 已加入（权限 $permission）"
            $state.Members++
        }
        else {
            Write-Err "$label 添加失败 -> $(Get-ApiError $r)"
            Write-Warn "  常见原因：①用户名写错（要用 Gitee 个人空间地址，不是昵称/邮箱）②私有仓库成员数超出套餐上限 ③对方设置了不接收邀请"
            Write-Warn "  可在网页端手动添加：仓库 → 管理 → 仓库成员 → 添加成员"
        }
        if ($i -lt $cfg.members.Count -and -not $DryRun) { Start-Sleep -Milliseconds 300 }
    }
    Write-Ok "本次成功添加 $($state.Members) 人"
    if (-not $DryRun) {
        $list = Invoke-Gitee -Method GET -Path "/repos/$full/collaborators" -Query @{ per_page = 100 }
        if ($list.Ok) {
            $logins = @($list.Data | ForEach-Object { $_.login })
            Write-Ok "当前仓库成员（不含所有者）：$($logins -join '、')"
        }
    }
}

# ================================================================ 4. 保护分支
Write-Step "4/6 设置保护分支：$defaultBranch（评审模式，仅管理员可推送/合并）"
if ($SkipProtection) {
    Write-Warn '已指定 -SkipProtection，跳过'
}
elseif (-not $state.Repo) {
    Write-Warn '仓库未就绪，跳过'
}
else {
    $prot       = $cfg.protection
    $pusher     = if ($prot.pusher) { [string]$prot.pusher } else { 'admin' }
    $merger     = if ($prot.merger) { [string]$prot.merger } else { 'admin' }
    $mode       = if ($prot.mode)   { [string]$prot.mode }   else { 'review' }
    $ruleBody   = @{ pusher = $pusher; merger = $merger; mode = $mode }

    # 先尝试新建规则，失败则更新已有规则
    $new = Invoke-Gitee -Method PUT -Path "/repos/$full/branches/setting/new" `
                        -Body ($ruleBody + @{ wildcard = $defaultBranch })
    if ($new.Ok -or $new.DryRun) {
        Write-Ok "保护分支规则已创建：$defaultBranch（pusher=$pusher, merger=$merger, mode=$mode）"
        $state.Protection = $true
    }
    else {
        Write-Warn "新建规则返回 $(Get-ApiError $new)，尝试更新已有规则…"
        $upd = Invoke-Gitee -Method PUT -Path "/repos/$full/branches/$([uri]::EscapeDataString($defaultBranch))/setting" -Body $ruleBody
        if ($upd.Ok -or $upd.DryRun) {
            Write-Ok "保护分支规则已更新：$defaultBranch（pusher=$pusher, merger=$merger, mode=$mode）"
            $state.Protection = $true
        }
        else {
            Write-Err "设置保护分支失败 -> $(Get-ApiError $upd)"
            Write-Warn '  请手动设置：仓库 → 管理 → 保护分支设置 → 新建规则'
            Write-Warn '  分支填 master；「可推送」选仓库管理员；「可合并」选仓库管理员；勾选「评审模式」'
        }
    }
}

# ================================================================ 5. 代码审查
Write-Step '5/6 设置代码审查（合并前必须通过评审）'
if (-not $cfg.reviewer -or -not $cfg.reviewer.enabled) {
    Write-Warn '配置未启用 reviewer，跳过'
}
elseif (-not $state.Repo) {
    Write-Warn '仓库未就绪，跳过'
}
else {
    $rv        = $cfg.reviewer
    $assignees = if ($rv.assignees) { [string]$rv.assignees } else { $owner }
    $body      = @{
        assignees        = $assignees
        testers          = if ($rv.testers) { [string]$rv.testers } else { $assignees }
        assignees_number = if ($null -ne $rv.assignees_number) { [int]$rv.assignees_number } else { 1 }
        testers_number   = if ($null -ne $rv.testers_number)   { [int]$rv.testers_number }   else { 0 }
    }
    $r = Invoke-Gitee -Method PUT -Path "/repos/$full/reviewer" -Body $body
    if ($r.Ok -or $r.DryRun) {
        Write-Ok "审查人：$assignees，最少 $($body.assignees_number) 人通过"
        $state.Review = 'on'
    }
    else {
        Write-Warn "API 返回 $(Get-ApiError $r)"
        Write-Warn '  该配置可能仅企业版可用，不影响「保护分支评审模式」的核心效果；如需可网页端设置：管理 → 代码审查设置'
        $state.Review = 'manual'
    }
}

# ================================================================ 6. 推送
Write-Step '6/6 绑定 origin 并推送本地代码'
$cloneUrl = "https://gitee.com/$full.git"
if ($SkipPush) {
    Write-Warn '已指定 -SkipPush，跳过'
    $state.Push = 'skipped'
}
elseif (-not (Test-Path (Join-Path $RepoRoot '.git'))) {
    Write-Err "本地目录不是 git 仓库：$RepoRoot（先 git init 并 commit）"
    $state.Push = 'no-repo'
}
else {
    Push-Location $RepoRoot
    try {
        git config --local core.quotepath false 2>$null
        $remotes = @(git remote 2>$null)
        if ($remotes -contains 'origin') {
            git remote set-url origin $cloneUrl
            Write-Ok "origin 已更新为 $cloneUrl"
        }
        else {
            git remote add origin $cloneUrl
            Write-Ok "origin 已添加：$cloneUrl"
        }

        $hasHead = $false
        git rev-parse --verify HEAD *> $null
        $hasHead = ($LASTEXITCODE -eq 0)

        if (-not $hasHead) {
            Write-Err '本地还没有任何提交，先执行 git add . ; git commit -m "init"'
            $state.Push = 'no-commit'
        }
        elseif ($DryRun) {
            Write-Warn '[dry-run] 将执行：git push -u origin HEAD'
            $state.Push = 'dry-run'
        }
        else {
            $out = git push -u origin HEAD 2>&1
            if ($LASTEXITCODE -eq 0) {
                Write-Ok '推送成功，$defaultBranch 分支已建立'
                $state.Push = 'ok'
            }
            else {
                Write-Err "推送失败（退出码 $LASTEXITCODE）"
                $out | Where-Object { $_ -match 'error|fatal|denied|authentication|hint' } | ForEach-Object { Write-Host "         $_" -ForegroundColor DarkGray }
                Write-Warn "  手动执行：git push -u origin HEAD（首次会弹窗要求登录 Gitee）"
                $state.Push = 'failed'
            }
        }
    }
    finally { Pop-Location }
}

# ================================================================ 汇总
Write-Step '配置结果'
$ownerCount = 1
$total      = $ownerCount + $state.Members
[pscustomobject]@{
    仓库         = if ($state.Repo) { "https://gitee.com/$full" } else { '未创建' }
    成员总数     = "$total 人（1 名管理员 + $($state.Members) 名成员）"
    保护分支     = if ($state.Protection) { "$defaultBranch：评审模式，仅管理员可推送/合并" } else { '未设置' }
    代码审查     = switch ($state.Review) { 'on' { '已设置（最少 1 人）' } 'manual' { '需网页端手动确认' } default { '未设置' } }
    推送         = switch ($state.Push) { 'ok' { '成功' } 'skipped' { '已跳过' } 'dry-run' { '试运行' } 'no-commit' { '本地无提交' } 'no-repo' { '本地非 git 仓库' } default { '失败' } }
    申请入口     = "https://gitee.com/$full/pulls"
} | Format-List

if ($total -lt 6) {
    Write-Warn "当前只统计到 $total 人，目标 6 人。补齐成员后重跑本脚本即可（幂等，不会重复添加）。"
}
Write-Host "`n提示：成员首次使用需在 Gitee 消息中心接受仓库邀请，然后按 CONTRIBUTING.md 提 PR 申请。" -ForegroundColor DarkGray
Write-Host "成员（非管理员）向 $defaultBranch 直接推送会被拒绝或自动转成 Pull Request —— 这就是「加代码需要申请」。" -ForegroundColor DarkGray
