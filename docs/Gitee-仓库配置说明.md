# Gitee 仓库配置说明（6 人协作 + 成员申请才能加代码）

本文件说明这个仓库在 Gitee 上是怎么配出来的，以及出问题时怎么手动补。

---

## 一、一键脚本（推荐）

### 最省事：一条命令（交互式，边跑边问）

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1 -Interactive
```

它会依次问你：令牌 → 私有还是公开 → 5 位成员的 Gitee 用户名，然后自动建仓库、拉人、设保护分支、推送。缺配置文件时会自动从模板生成。

### 成员还没凑齐？先建仓库，以后再补

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1 -Interactive -SkipMembers
```

只做：建仓库 → 推送代码 → `master` 保护分支 + 评审模式 + 代码审查。**这些都不依赖成员**，先建好就能用。
等凑齐人之后，再跑一次（去掉 `-SkipMembers`，或在网页端 管理 → 仓库成员 添加），脚本幂等，不会重建仓库、不会重复加人。

> 成员数达到 6 之前，PR 页面上只有你自己能提/合并；不影响保护规则生效。

### 或者先填配置再跑（适合一次填好、以后重跑）

1. 在 Gitee 生成私人令牌：**设置 → 私人令牌 → 生成新令牌**
   勾选权限：`user_info`、`projects`、`pull_requests`
2. 复制配置模板并填写：

   ```powershell
   Copy-Item .\gitee.config.example.json .\gitee.config.json
   notepad .\gitee.config.json      # 填 owner、repo、5 位成员的 Gitee 用户名
   ```

3. 试运行看计划（不做任何修改）：

   ```powershell
   $env:GITEE_TOKEN = '你的令牌'
   pwsh -File .\scripts\setup-gitee.ps1 -DryRun
   ```

4. 正式执行：

   ```powershell
   pwsh -File .\scripts\setup-gitee.ps1
   ```

脚本做的事：建仓库 → 拉 5 名成员（push 权限）→ 主分支设为「保护分支 + 评审模式」（仅管理员推送/合并）→ 设置代码审查（最少 1 人）→ 绑定 origin 并推送。
**幂等**：重复执行不会重复建仓库或重复加人；成员没加成功时补上用户名重跑即可。

> 令牌只放在环境变量/内存里，不写盘、不写进 `.git/config`。`gitee.config.json` 已被 `.gitignore` 忽略。

---

## 二、网页端手动配置（脚本失败时的备选）

### 1. 创建仓库

- 右上角「+」→ 新建仓库
- 仓库名、简介按需填；**不要**勾选「使用 README 初始化」（保持空仓库，方便直接推本地提交）
- 私有/公开按课程要求选

### 2. 添加 6 名成员（含自己）

- 仓库 → **管理** → **仓库成员** → 添加成员
- 逐个填成员的 **Gitee 个人空间地址**（不是昵称、不是邮箱），权限选「开发者 / push」
- 对方需要在消息中心**接受邀请**
- 成员总数 = 1（管理员）+ 5（成员）= 6

> 如果加成员报错，常见是：仓库是私有的而账号套餐成员数已满；或用户名写成了昵称。可把仓库改为公开（课程作业通常可以用公开仓库），成员数即不受限。

### 3. 设置保护分支（关键：这一步实现"加代码需要申请"）

仓库 → **管理** → **保护分支设置** → 新建规则：

| 选项 | 填什么 | 作用 |
| --- | --- | --- |
| 分支/通配符 | `master` | 保护主分支 |
| 可推送 | **仓库管理员** | 只有管理员能直接推送，成员推不上去 |
| 可合并 Pull Request | **仓库管理员** | 只有管理员能合并 PR |
| 模式 | **评审模式** | 成员推送被拒时，Gitee 自动把这次推送转成 Pull Request |

评审模式效果：成员 `git push origin master` 不会报错卡死，而是提示「已自动创建 Pull Request」，成员的改动就变成一次"申请"，等管理员评审合并。

### 4. 代码审查设置（合并前必须有人通过）

仓库 → **管理** → **代码审查设置**：

- 指派审查人员：管理员自己（可多个，逗号分隔）
- 最少审查人数：`1`
- 测试人员 / 最少测试人数：可不填

这样任何 PR 在没人通过评审前，合并按钮不可用。

### 5. 补充建议

- 仓库 → 管理 → **Pull Request 设置**：开启「合并后删除源分支」
- 仓库 → 管理 → **推送规则设置**：可开启「单文件大小限制 10MB」，防止误传大文件
- `master` 之外，建议成员一律用 `feat/xxx`、`fix/xxx` 分支开发

---

## 三、对应关系：这套配置如何满足需求

| 需求 | 落到 Gitee 的哪个开关 |
| --- | --- |
| 多人协作仓库 | 仓库 + 6 名成员（1 管理员 + 5 成员） |
| 我自己是成员 | 创建者即仓库所有者 + 管理员，计入 6 人 |
| 成员添加代码需要申请 | 保护分支「评审模式」+ 可推送=管理员 + 可合并=管理员 + 代码审查最少 1 人 |

---

## 四、常见问题

### 1. 加成员报错 / 提示用户名不存在

- 用户名必须是 Gitee **个人空间地址**（`https://gitee.com/` 后面那段），不是昵称、不是邮箱、不是手机号。
- 让成员自己打开 `https://gitee.com/profile`，地址栏里 `gitee.com/` 后面的就是。
- 报「超出成员数上限」= 私有仓库受账号套餐限制，把仓库改成公开（设置 → 基本信息 → 开源）后重跑脚本。

### 2. `-Interactive` 卡住不动

必须在**真实的 PowerShell 窗口**里运行（开始菜单 → Windows PowerShell），不能通过管道、重定向或后台方式喂输入。
如果习惯先填配置，就改用：编辑 `gitee.config.json` → `powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1`。

### 3. 脚本报 `Unexpected token`，中文全变乱码

`.ps1` 被存成了「UTF-8 无 BOM」，Windows PowerShell 5.1 会按 GBK 解析。修复（粘到 PowerShell 里执行一次）：

```powershell
$p = '.\scripts\setup-gitee.ps1'
$t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
[IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding($true)))
```

### 4. 推送时要求登录 / 推送失败

在弹窗里用 Gitee 账号登录即可；或在 Gitee「设置 → 私人令牌」勾选 `projects` 后，用
`git remote set-url origin https://oauth2:令牌@gitee.com/<用户名>/<仓库名>.git` 临时推送（推完记得改回不带令牌的地址）。

### 5. 成员说「推不上去」

这是**预期行为**：受保护的 `master` 只有管理员能推。让成员推自己的 `feat/xxx` 分支，然后在网页发起 Pull Request。
如果连自己的分支都推不上去，说明成员权限还是 `pull`，改成 `push` 即可。

### 6. 仓库地址是怎么来的

仓库网址 = `https://gitee.com/<owner>/<repo>`，两个值都在 `gitee.config.json` 里：

- `owner`：你的 Gitee **空间地址**（不是显示名）。本仓库是 `zhuwj1221`，显示名是 `Zwj`，两者不同，仓库路径只用前者。
- `repo`：仓库名。本仓库是已有的 `siduchishuixiaoyouxiwangyeban`。

注意别和显示名搞混：`gitee.com/Zwj` 是另一个人（`allen (zwj)`），`gitee.com/zhuwj1221` 才是你。
`owner` 留空时脚本会用令牌所属账号自动填充，不会填错。

### 7. 推送时出现 `git : remote: Powered by GITEE.COM` 红字、脚本就中断了

这是 Windows PowerShell 的老问题：`git push` 的进度信息走 **stderr**，在
`$ErrorActionPreference='Stop'` 下会被当成 `NativeCommandError` 抛出，脚本当场中断——
**此时推送往往已经成功**，只是后面的「保护分支」和「代码审查」没来得及设置。

脚本已改为通过 `cmd /c` 合并输出，不再误判。若你手动遇到过，先确认推送结果，再重跑脚本补齐：

```powershell
git ls-remote https://gitee.com/zhuwj1221/siduchishuixiaoyouxiwangyeban.git
```

有 `refs/heads/master` 就说明代码已经在远端，直接重跑脚本即可（幂等）。

## 五、API 参考（脚本用到的接口）

| 用途 | 方法与路径 |
| --- | --- |
| 校验令牌 / 取用户名 | `GET /user` |
| 创建仓库 | `POST /user/repos` |
| 添加成员 | `PUT /repos/{owner}/{repo}/collaborators/{username}`（`permission=push`） |
| 新建保护分支规则 | `PUT /repos/{owner}/{repo}/branches/setting/new`（`mode=review`） |
| 修改保护分支规则 | `PUT /repos/{owner}/{repo}/branches/{branch}/setting` |
| 代码审查设置 | `PUT /repos/{owner}/{repo}/reviewer` |
| 查看成员 | `GET /repos/{owner}/{repo}/collaborators` |

文档：<https://gitee.com/api/v5/swagger>
