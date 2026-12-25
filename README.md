# 军事理论期末作业 · 小组协作仓库

6 人小组的期末作业协作仓库。**主分支（`master`）受保护：任何人（包括成员）都不能直接推送代码，所有改动必须通过 Pull Request 申请，经管理员评审通过后合并。**

---

## 一、协作规则（一句话版）

> 想要往仓库里加代码 → 推送到自己的分支 → 在 Gitee 发起 Pull Request → 管理员评审并把请求合并。

- 6 名成员（含管理员 1 名）全部在仓库成员列表内
- 主分支 `master` 设置为「保护分支 + 评审模式」，仅管理员可推送、仅管理员可合并
- 成员无直接推送权限，向 `master` 推送会被 Gitee 自动转成 Pull Request（即"申请"）
- 详细流程见 [CONTRIBUTING.md](CONTRIBUTING.md)，成员名单见 [TEAM.md](TEAM.md)

## 二、成员与分工

| 角色 | 人数 | 权限 |
| --- | --- | --- |
| 管理员（组长） | 1 | 推送、评审、合并 PR、管理成员 |
| 成员 | 5 | 推送自己的分支、发起 PR、参与评审意见 |

具体名单与章节分工填写在 [TEAM.md](TEAM.md)。

## 三、目录结构

```
.
├─ README.md                 本文件：仓库说明与协作规则
├─ CONTRIBUTING.md           贡献规范：分支命名、提交信息、PR 申请与评审流程
├─ TEAM.md                   6 人成员表与分工进度
├─ gitee.config.example.json 一键配置脚本的配置模板（复制为 gitee.config.json 使用）
├─ scripts/
│   └─ setup-gitee.ps1       一键完成：建仓库 + 添加 6 名成员 + 保护分支 + 推送
├─ .gitee/
│   ├─ PULL_REQUEST_TEMPLATE.md  发起 PR 时自动带出的申请模板
│   └─ ISSUE_TEMPLATE.md         任务/问题模板
└─ docs/
    ├─ README.md             各目录用途说明
    ├─ 分工与进度.md          章节分工、时间节点、完成状态
    ├─ 资料/                  参考文献、原始素材（大文件放这里）
    └─ 定稿/                  最终提交版文档
```

## 四、管理员首次初始化（一次性）

需要有一个 Gitee 私人令牌（设置 → 私人令牌，勾选 `user_info`、`projects`、`pull_requests`），然后在本目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitee.ps1 -Interactive
```

交互式问三件事：令牌 → 私有还是公开 → 5 位成员的 Gitee 用户名，随后自动完成「建仓库 → 加 6 名成员 → 主分支保护 + 评审模式 → 代码审查 → 推送」。
详细说明与失败排查见 [docs/Gitee-仓库配置说明.md](docs/Gitee-仓库配置说明.md)。

## 五、第一次怎么用（新成员必读）

1. 登录 Gitee，确认已收到并接受仓库邀请（消息中心或仓库页面提示）。
2. 配置 Git 身份（只需一次）：

   ```bash
   git config --global user.name  "你的名字"
   git config --global user.email "你的Gitee邮箱"
   ```

3. 克隆仓库：

   ```bash
   git clone https://gitee.com/<管理员用户名>/<仓库名>.git
   cd <仓库名>
   ```

4. 之后的每一次改动，都按 [CONTRIBUTING.md](CONTRIBUTING.md) 的"申请流程"走：

   ```bash
   git checkout -b feat/第3章-现代战争
   # ……编辑文件……
   git add .
   git commit -m "feat(第3章): 补充信息化战争案例"
   git push -u origin feat/第3章-现代战争
   ```

5. 到 Gitee 仓库页面点「+ Pull Request」，源分支选自己的分支，目标分支选 `master`，按模板填写后提交申请。
6. 管理员评审通过并合并，改动才会进入 `master`。

## 六、管理员要做的事

- 收到 PR 通知后 24 小时内评审：看内容、看冲突、写评审意见
- 合并前确认：无冲突、格式一致、未提交无关文件（见 `.gitignore`）
- 成员增删、分支保护规则调整，见 [docs/Gitee-仓库配置说明.md](docs/Gitee-仓库配置说明.md)

## 七、许可

课程作业，仅供组内使用。
