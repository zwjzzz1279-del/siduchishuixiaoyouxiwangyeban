# Gitee 仓库配置说明（6 人协作 + 成员申请才能加代码）

本文件说明这个仓库在 Gitee 上是怎么配出来的，以及出问题时怎么手动补。

---

## 一、一键脚本（推荐）

### 最省事：一条命令（交互式，边跑边问）

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1 -Interactive
```

它会依次问你：令牌 → 私有还是公开 → 5 位成员的 Gitee 用户名，然后自动建仓库、拉人、设保护分支、推送。缺配置文件时会自动从模板生成。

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

## 四、API 参考（脚本用到的接口）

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
