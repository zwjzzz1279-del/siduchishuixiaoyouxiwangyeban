#Requires -Version 5.1
<#
.SYNOPSIS
    一键把本地仓库配置成「Gitee 多人协作 + 成员改代码必须申请（PR 评审）」的仓库。

.DESCRIPTION
    按顺序完成：
      1. 校验私人令牌，取得当前登录用户名
      2. 创建仓库（已存在则跳过）
      3. 把 5 名成员加入仓库（push 权限）
      4. 把主分支设为保护分支 + 评审模式：仅管理员可推送、仅管理员可合并
         成员向主分支推送时，Gitee 会自动转成 Pull Request = 提交申请
      5. 设置代码审查：最少 1 人评审通过才允许合并
      6. 绑定 origin 并推送本地代码
    全部步骤幂等，可重复执行；令牌只存在内存里，不写盘、不写进 git remote。

.PARAMETER ConfigPath
    配置文件路径，默认仓库根目录下 gitee.config.json（由 gitee.config.example.json 复制）

.PARAMETER Token
    Gitee 私人令牌，默认取环境变量 $env:GITEE_TOKEN；都没有则交互式输入。
    令牌需要勾选权限：user_info、projects、pull_requests。

.EXAMPLE
    $env:GITEE_TOKEN = '你的令牌'
    powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1

.EXAMPLE
    .\scripts\setup-gitee.ps1 -DryRun      # 只打印计划，不做任何修改
#>
[CmdletBinding()]
param(
    [string]$ConfigPath,
    [string]$Token = $env:GITEE_TOKEN,
    [switch]$SkipMembers,
    [switch]$SkipProtection,
    [switch]$SkipPush,
    [switch]$DryRun,
    [switch]$Interactive
)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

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
    $example = Join-Path $RepoRoot 'gitee.config.example.json'
    if ($Interactive -and (Test-Path $example)) {
        Copy-Item $example $ConfigPath
        Write-Host "已根据模板生成 $ConfigPath" -ForegroundColor DarkGray
    }
    else {
        throw "找不到配置文件：$ConfigPath`n请先复制 gitee.config.example.json 为 gitee.config.json 并填写。"
    }
}
$cfg = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($Token)) {
    $secure = Read-Host -AsSecureString ' 请输入 Gitee 私人令牌（输入内容不显示）'
    $Token  = [System.Net.NetworkCredential]::new('', $secure).Password.Trim()
}
if ([string]::IsNullOrWhiteSpace($Token)) { throw '未提供 Gitee 私人令牌' }

# ---------------------------------------------------------------- 交互补全（可选）
if ($Interactive) {
    Write-Step '交互补全：仓库名与 5 名成员'
    if ([string]::IsNullOrWhiteSpace($cfg.repo)) {
        $answer = Read-Host ' 仓库名（回车用 military-theory-final）'
        $cfg.repo = if ($answer) { $answer.Trim() } else { 'military-theory-final' }
    }
    $vis = Read-Host ' 仓库是否私有？（回车=私有 / 输入 n=公开；仓库已存在时此项无效）'
    $cfg.private = -not ($vis -match '^\s*[nN]')

    if ($SkipMembers) {
        Write-Warn ' 已指定 -SkipMembers：本次只建仓库和权限，成员以后再补'
    }
    else {
        $current = @($cfg.members)
        $filled  = @()
        Write-Host ' 成员暂时没有？直接一路回车跳过，之后随时重跑补上。' -ForegroundColor DarkGray
        for ($i = 0; $i -lt 5; $i++) {
            $default = ''
            if ($i -lt $current.Count) { $default = [string]$current[$i].username }
            if ($default -match '^member\d+$') { $default = '' }

            $prompt = " 成员 $($i + 1) 的 Gitee 用户名"
            if ($default) { $prompt += "（回车保留 $default）" }
            $value = Read-Host $prompt
            if ([string]::IsNullOrWhiteSpace($value)) { $value = $default }
            if ([string]::IsNullOrWhiteSpace($value)) {
                Write-Warn " 成员 $($i + 1) 留空，稍后可在网页端补加"
                continue
            }
            $filled += [pscustomobject]@{ username = $value.Trim(); permission = 'push'; name = "成员$($i + 1)" }
        }
        $cfg.members = $filled
    }

    # 回写到 gitee.config.json，下次直接重跑即可（该文件已被 .gitignore 忽略）
    try {
        $cfg | ConvertTo-Json -Depth 6 | Set-Content -Path $ConfigPath -Encoding UTF8
        Write-Ok "填写结果已保存到 $ConfigPath"
    }
    catch { Write-Warn "无法写回配置：$($_.Exception.Message)" }
}

if ([string]::IsNullOrWhiteSpace($cfg.repo)) { throw '配置文件里 repo（仓库名）不能为空' }

$state = [ordered]@{
    Repo       = $false
    Members    = 0
    Protection = $false
    Review     = 'unknown'
    Push       = 'skipped'
}

# ---------------------------------------------------------------- HTTP 封装
function Invoke-Http {
    param(
        [Parameter(Mandatory)][string]$Method,
        [Parameter(Mandatory)][string]$Uri,
        [hashtable]$Form
    )

    if ($DryRun) {
        return [pscustomobject]@{ Status = 0; Ok = $true; Data = $null; Raw = '(dry-run)'; DryRun = $true }
    }

    $request = [System.Net.HttpWebRequest]::Create($Uri)
    $request.Method      = $Method
    $request.Timeout     = 60000
    $request.UserAgent   = 'gitee-collab-setup/1.0'
    $request.KeepAlive   = $false

    if ($Form) {
        $pairs = ($Form.GetEnumerator() | ForEach-Object {
            '{0}={1}' -f [uri]::EscapeDataString([string]$_.Key), [uri]::EscapeDataString([string]$_.Value)
        }) -join '&'
        $bytes = [Text.Encoding]::UTF8.GetBytes($pairs)
        $request.ContentType   = 'application/x-www-form-urlencoded; charset=UTF-8'
        $request.ContentLength = $bytes.Length
        $stream = $request.GetRequestStream()
        $stream.Write($bytes, 0, $bytes.Length)
        $stream.Close()
    }

    $statusCode = 0
    $body       = ''
    $response   = $null
    try {
        $response = $request.GetResponse()
        $statusCode = [int]$response.StatusCode
        $reader = New-Object System.IO.StreamReader($response.GetResponseStream(), [Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        $reader.Close()
    }
    catch [System.Net.WebException] {
        $errResponse = $_.Exception.Response
        if ($errResponse) {
            $statusCode = [int]$errResponse.StatusCode
            try {
                $reader = New-Object System.IO.StreamReader($errResponse.GetResponseStream(), [Text.Encoding]::UTF8)
                $body = $reader.ReadToEnd()
                $reader.Close()
            }
            catch { $body = $_.Exception.Message }
        }
        else {
            return [pscustomobject]@{ Status = 0; Ok = $false; Data = $null; Raw = Mask $_.Exception.Message; DryRun = $false }
        }
    }
    finally {
        if ($response) { $response.Close() }
    }

    $data = $null
    if ($body) { try { $data = $body | ConvertFrom-Json } catch { } }

    [pscustomobject]@{
        Status  = $statusCode
        Ok      = ($statusCode -ge 200 -and $statusCode -lt 300)
        Data    = $data
        Raw     = Mask $body
        DryRun  = $false
    }
}

function Invoke-Gitee {
    param(
        [Parameter(Mandatory)][string]$Method,
        [Parameter(Mandatory)][string]$Path,
        [hashtable]$Body,
        [hashtable]$Query
    )
    $q = [ordered]@{ access_token = $Token }
    if ($Query) { foreach ($k in $Query.Keys) { $q[$k] = $Query[$k] } }
    $qs  = ($q.GetEnumerator() | ForEach-Object { '{0}={1}' -f $_.Key, [uri]::EscapeDataString([string]$_.Value) }) -join '&'
    Invoke-Http -Method $Method -Uri "$ApiBase$Path`?$qs" -Form $Body
}

function Get-ApiError {
    param($Result)
    if ($Result.Data -and $Result.Data.message) { return "HTTP $($Result.Status): $($Result.Data.message)" }
    $text = ([string]$Result.Raw).Trim()
    if ($text.Length -gt 200) { $text = $text.Substring(0, 200) + '...' }
    return "HTTP $($Result.Status): $text"
}

# 执行 git 命令。
# 关键点：git 会把 "remote: ..." 之类的进度信息写到 stderr，PowerShell 5.1 在
# $ErrorActionPreference='Stop' 下会把这类 stderr 当成 NativeCommandError 抛异常，
# 导致推送其实成功了、脚本却中断在推送这一步（保护分支/代码审查就再也不会设置）。
# 所以统一交给 cmd 合并 stdout+stderr，再一次性取回，避免误判。
function Invoke-Git {
    param([Parameter(Mandatory)][string[]]$Arguments)
    $commandLine = 'git ' + ($Arguments -join ' ')
    $output = cmd /c "$commandLine 2>&1"
    [pscustomobject]@{
        Code   = $LASTEXITCODE
        Output = @($output | ForEach-Object { [string]$_ })
    }
}

# ================================================================ 1. 校验令牌
Write-Step '1/6 校验 Gitee 私人令牌'
$who = Invoke-Gitee -Method GET -Path '/user'
if (-not $DryRun) {
    if (-not $who.Ok) {
        throw "令牌无效或权限不足 -> $(Get-ApiError $who)`n请到 Gitee「设置 → 私人令牌」重新生成，勾选 user_info、projects、pull_requests。"
    }
}

$login = if ($who.Data) { $who.Data.login } else { $null }
$owner = if ($cfg.owner) { $cfg.owner } elseif ($login) { $login } else { '<令牌所属账号>' }
if ($login -and $cfg.owner -and ($cfg.owner -ne $login)) {
    Write-Warn "配置里的 owner=$($cfg.owner) 与令牌账号 $login 不一致，已自动改用 $login"
    $owner = $login
}
$repo  = $cfg.repo
$full  = "$owner/$repo"
Write-Ok "登录用户：$(if ($login) { $login } else { '(dry-run)' })"
Write-Ok "目标仓库：$full"

# ================================================================ 2. 创建仓库
Write-Step "2/6 创建仓库 $full"
$existing = Invoke-Gitee -Method GET -Path "/repos/$full"

if ($existing.Ok) {
    if ($DryRun) { Write-Warn 'dry-run：将检查仓库是否已存在' }
    else { Write-Warn '仓库已存在，跳过创建' }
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
        auto_init   = 'false'   # 不初始化：直接推本地首个提交，避免无关历史冲突
    }
    $created = Invoke-Gitee -Method POST -Path '/user/repos' -Body $body
    if ($created.Ok) {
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
Write-Step '3/6 添加成员（含管理员共 6 人）'
if ($SkipMembers) {
    Write-Warn '已指定 -SkipMembers，跳过'
}
elseif (-not $cfg.members -or @($cfg.members).Count -eq 0) {
    Write-Warn '配置里没有 members，跳过'
}
else {
    $members = @($cfg.members)
    $i = 0
    foreach ($m in $members) {
        $i++
        $username   = ([string]$m.username).Trim()
        $permission = if ($m.permission) { [string]$m.permission } else { 'push' }
        $label      = if ($m.name) { "$($m.name)($username)" } else { $username }

        if ([string]::IsNullOrWhiteSpace($username) -or $username -match '^member\d+$') {
            Write-Err "$label -> 用户名还是占位符，请在 gitee.config.json 里填真实 Gitee 用户名"
            continue
        }
        if ($username -eq $owner) {
            Write-Warn "$label 就是仓库所有者（管理员），无需添加"
            continue
        }

        $r = Invoke-Gitee -Method PUT -Path "/repos/$full/collaborators/$([uri]::EscapeDataString($username))" -Body @{ permission = $permission }
        if ($r.Ok) {
            Write-Ok "$label 已加入（权限 $permission）"
            $state.Members++
        }
        else {
            Write-Err "$label 添加失败 -> $(Get-ApiError $r)"
            Write-Warn '  常见原因：①用户名写错（要填 Gitee 个人空间地址，不是昵称/邮箱）②私有仓库成员数超套餐上限 ③对方不接受邀请'
            Write-Warn '  网页端手动添加：仓库 → 管理 → 仓库成员 → 添加成员'
        }
        if ($i -lt $members.Count -and -not $DryRun) { Start-Sleep -Milliseconds 300 }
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

# ================================================================ 4. 推送
Write-Step '4/6 绑定 origin 并推送本地代码（先把分支推上去，保护规则才有分支可保护）'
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
        Invoke-Git @('config', '--local', 'core.quotepath', 'false') | Out-Null
        $remotes = (Invoke-Git @('remote')).Output
        if ($remotes -contains 'origin') {
            Invoke-Git @('remote', 'set-url', 'origin', $cloneUrl) | Out-Null
            Write-Ok "origin 已更新为 $cloneUrl"
        }
        else {
            Invoke-Git @('remote', 'add', 'origin', $cloneUrl) | Out-Null
            Write-Ok "origin 已添加：$cloneUrl"
        }

        $hasHead = ((Invoke-Git @('rev-parse', '--verify', 'HEAD')).Code -eq 0)

        if (-not $hasHead) {
            Write-Err '本地还没有任何提交，先执行：git add . ; git commit -m "init"'
            $state.Push = 'no-commit'
        }
        elseif ($DryRun) {
            Write-Warn '[dry-run] 将执行：git push -u origin HEAD'
            $state.Push = 'dry-run'
        }
        else {
            $result = Invoke-Git @('push', '-u', 'origin', 'HEAD')
            if ($result.Code -eq 0) {
                Write-Ok "推送成功，远端 $defaultBranch 分支已就绪"
                $state.Push = 'ok'
            }
            else {
                Write-Err "推送失败（退出码 $($result.Code)）"
                $result.Output | Where-Object { $_ -match 'error|fatal|denied|authentication|hint|rejected|remote:' } | ForEach-Object { Write-Host "         $_" -ForegroundColor DarkGray }
                Write-Warn '  手动执行：git push -u origin HEAD（首次会弹窗要求登录 Gitee 账号）；也可直接手动推送后重跑脚本'
                $state.Push = 'failed'
            }
        }
    }
    finally { Pop-Location }
}

# ================================================================ 5. 保护分支
Write-Step "5/6 设置保护分支 $defaultBranch（评审模式：成员只能提 PR 申请）"
if ($SkipProtection) {
    Write-Warn '已指定 -SkipProtection，跳过'
}
elseif (-not $state.Repo) {
    Write-Warn '仓库未就绪，跳过'
}
else {
    $pusher   = if ($cfg.protection.pusher) { [string]$cfg.protection.pusher } else { 'admin' }
    $merger   = if ($cfg.protection.merger) { [string]$cfg.protection.merger } else { 'admin' }
    $mode     = if ($cfg.protection.mode)   { [string]$cfg.protection.mode }   else { 'review' }
    $ruleBody = @{ pusher = $pusher; merger = $merger; mode = $mode }

    $new = Invoke-Gitee -Method PUT -Path "/repos/$full/branches/setting/new" -Body ($ruleBody + @{ wildcard = $defaultBranch })
    if ($new.Ok) {
        Write-Ok "保护分支规则已创建：$defaultBranch（可推送=$pusher，可合并=$merger，模式=$mode）"
        $state.Protection = $true
    }
    else {
        Write-Warn "新建规则返回 $(Get-ApiError $new)，改为更新已有规则…"
        $upd = Invoke-Gitee -Method PUT -Path "/repos/$full/branches/$([uri]::EscapeDataString($defaultBranch))/setting" -Body $ruleBody
        if ($upd.Ok) {
            Write-Ok "保护分支规则已更新：$defaultBranch（可推送=$pusher，可合并=$merger，模式=$mode）"
            $state.Protection = $true
        }
        else {
            Write-Err "设置保护分支失败 -> $(Get-ApiError $upd)"
            Write-Warn '  手动设置：仓库 → 管理 → 保护分支设置 → 新建规则'
            Write-Warn "  分支填 $defaultBranch；可推送=仓库管理员；可合并=仓库管理员；勾选「评审模式」"
        }
    }
}

# ================================================================ 6. 代码审查
Write-Step '6/6 设置代码审查（合并前必须评审通过）'
if (-not $cfg.reviewer -or -not $cfg.reviewer.enabled) {
    Write-Warn '配置未启用 reviewer，跳过'
}
elseif (-not $state.Repo) {
    Write-Warn '仓库未就绪，跳过'
}
else {
    $assignees = if ($cfg.reviewer.assignees) { [string]$cfg.reviewer.assignees } else { $owner }
    $body = @{
        assignees        = $assignees
        testers          = if ($cfg.reviewer.testers) { [string]$cfg.reviewer.testers } else { $assignees }
        assignees_number = if ($null -ne $cfg.reviewer.assignees_number) { [int]$cfg.reviewer.assignees_number } else { 1 }
        testers_number   = if ($null -ne $cfg.reviewer.testers_number)   { [int]$cfg.reviewer.testers_number }   else { 0 }
    }
    $r = Invoke-Gitee -Method PUT -Path "/repos/$full/reviewer" -Body $body
    if ($r.Ok) {
        Write-Ok "审查人：$assignees，最少 $($body.assignees_number) 人通过评审才能合并"
        $state.Review = 'on'
    }
    else {
        Write-Warn "API 返回 $(Get-ApiError $r)"
        Write-Warn '  该配置在部分账号类型下不可用，不影响「保护分支评审模式」的核心效果；'
        Write-Warn '  可在网页端补：仓库 → 管理 → 代码审查设置 → 最少审查人数 1'
        $state.Review = 'manual'
    }
}

# ================================================================ 汇总
Write-Step '配置结果'
$total = 1 + $state.Members

$reviewText = '未设置'
switch ($state.Review) {
    'on'     { $reviewText = '已设置（最少 1 人）' }
    'manual' { $reviewText = '需网页端手动确认' }
}

$pushText = '失败'
switch ($state.Push) {
    'ok'        { $pushText = '成功' }
    'skipped'   { $pushText = '已跳过' }
    'dry-run'   { $pushText = '试运行' }
    'no-commit' { $pushText = '本地无提交' }
    'no-repo'   { $pushText = '本地非 git 仓库' }
}

if ($state.Repo) { $repoText = "https://gitee.com/$full" } else { $repoText = '未创建' }
if ($state.Protection) { $protText = "$defaultBranch：评审模式，仅管理员可推送/合并" } else { $protText = '未设置' }

[pscustomobject]@{
    '仓库地址'    = $repoText
    '成员总数'    = "$total 人（1 名管理员 + $($state.Members) 名成员）"
    '保护分支'    = $protText
    '代码审查'    = $reviewText
    '推送'        = $pushText
    'PR 申请入口' = "https://gitee.com/$full/pulls"
} | Format-List

if ($total -lt 6) {
    Write-Warn "当前只统计到 $total 人，目标 6 人。补好用户名后重跑本脚本即可（幂等，不会重复添加）。"
}
Write-Host "`n提示：成员首次使用需在 Gitee 消息中心接受仓库邀请，然后按 CONTRIBUTING.md 提 PR 申请。" -ForegroundColor DarkGray
Write-Host "非管理员向 $defaultBranch 推送会被拒绝并自动转成 Pull Request —— 这就是「加代码需要申请」。" -ForegroundColor DarkGray
