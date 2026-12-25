# 贡献规范（CONTRIBUTING）

本仓库采用 **"分支开发 + Pull Request 申请 + 管理员评审"** 的协作方式。主分支 `master` 受保护，**任何人都不能直接推送**，所有代码/文档改动都要走申请流程。

---

## 一、申请流程（成员）

### 1. 同步主干

```bash
git checkout master
git pull origin master
```

### 2. 新建自己的分支

分支名格式：`类型/章节或内容-简述`

| 类型前缀 | 用途 | 示例 |
| --- | --- | --- |
| `feat/` | 新增章节、新增内容 | `feat/第4章-国防动员` |
| `fix/` | 修正错误、补充资料 | `fix/参考文献格式` |
| `docs/` | 纯文档改动（排版、目录） | `docs/目录调整` |
| `chore/` | 杂项（模板、配置） | `chore/更新分工表` |

```bash
git checkout -b feat/第4章-国防动员
```

> 分支名只用中文、字母、数字和 `-`，不要用空格。

### 3. 修改并提交

```bash
git add .
git commit -m "feat(第4章): 补充国防动员体系一节"
```

提交信息格式：`类型(范围): 一句话说明`

- 类型：`feat` / `fix` / `docs` / `chore` / `refactor`
- 范围：章节号或模块，如 `第4章`、`参考文献`
- 一句话说明不超过 50 字，说明"做了什么"，不要写"更新文件"

### 4. 推送并申请

```bash
git push -u origin feat/第4章-国防动员
```

推送后到 Gitee 仓库页面点击「+ Pull Request」：

- **源分支**：你刚推上去的分支
- **目标分支**：`master`
- **标题**：与提交信息保持一致
- **内容**：按 `.gitee/PULL_REQUEST_TEMPLATE.md` 模板填写（改了哪些文件、涉及章节、是否影响他人内容）

> 如果管理员把 `master` 设为评审模式保护分支，向 `master` 推送时 Gitee 会自动帮你创建一个 PR，效果相同。

### 5. 等待评审

- 状态为「开启」= 申请已提交，等待管理员处理
- 管理员提出修改意见时，**在你自己的分支上继续 commit + push 即可**，PR 会自动更新，不要新建 PR
- 合并后可以删除远端分支：

  ```bash
  git push origin --delete feat/第4章-国防动员
  git checkout master && git pull origin master
  ```

---

## 二、评审规则（管理员）

| 项目 | 要求 |
| --- | --- |
| 最少评审人数 | 1（管理员本人） |
| 合并权限 | 仅管理员 |
| 必须检查 | ① 无冲突 ② 未提交无关大文件/临时文件 ③ 内容不与他人章节重复 ④ 格式（标题层级、参考文献）一致 |
| 处理时限 | 收到通知后 24 小时内 |
| 驳回方式 | 在 PR 下留评审意见，不合并；成员改完后重新推送 |

合并方式统一使用 **Merge（普通合并）** 或 **Squash（压缩为一次提交）**，不要使用 Rebase 合并。

---

## 三、禁止事项

- ❌ 直接往 `master` 强推（`git push -f`）—— 会被保护分支拒绝，也可能被管理员移除权限
- ❌ 提交 `.docx` 的临时锁文件（`~$xxx.docx`）、个人草稿、`.env` / 令牌
- ❌ 一个 PR 混改多个章节（评审无法通过，请拆成多个分支）
- ❌ 删除或覆盖他人已经合入的章节内容

---

## 四、大文件与二进制文件

- 单文件建议不超过 10 MB；图片、PDF、音视频等放进 `docs/资料/` 并说明来源
- Word/PPT 文件请先在本地另存为正式版再提交，避免提交过程中的锁文件
- 二进制文件 `.gitattributes` 已标记为 `binary`，不会被换行符转换破坏

---

## 五、冲突处理

```bash
git checkout master
git pull origin master
git checkout 你的分支
git rebase master          # 把主干最新提交垫到你分支下面
# 若有冲突：编辑冲突文件 -> git add -> git rebase --continue
git push --force-with-lease origin 你的分支
```

`--force-with-lease` 只影响你自己的分支，是安全的；对 `master` 永远不要使用。
