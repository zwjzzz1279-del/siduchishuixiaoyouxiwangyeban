# 四渡赤水 · 1935 军事推演

> 军事理论课程实践作业 —— 以 1935 年中央红军四渡赤水为背景的**回合制军事推演小游戏**
> 纯 HTML / CSS / JavaScript，**零依赖、零构建**，双击 `index.html` 即可游玩。

**在线试玩**：<https://siduchishuixiaoyouxiwangyeban.netlify.app>

---

## 一、这是什么

1935 年 1 月至 3 月，中央红军在川黔滇边四次渡过赤水河，在数十万国民党军的围追堵截中来回穿插，最终南渡乌江、佯攻贵阳、西进云南，从皎平渡北渡金沙江，彻底摆脱追兵。这是长征中公认最精彩的一次机动作战。

本项目把它做成一个可以"亲手走一遍"的推演游戏：

- **地图** 20 个地点按**真实经纬度**投影到 760×520 画布，底图用卫星影像（Esri World Imagery，带暗角），赤水河 / 金沙江按真实河道绘制
- **地点事件卡** 鼠标悬停任意地点，屏幕中央弹出该地的 1935 年史实（纸面卡片，不挡行军点击；战报弹窗打开时自动让位）
- **四渡判定** 每次跨越赤水河算一次"渡"，方向必须符合 **西 → 东 → 西 → 东**，否则不计入
- **回合制** 每移动一次消耗 1 回合、消耗补给；30 回合内必须完成四渡并抵达皎平渡
- **敌军 AI** 四路敌军（川军、滇军、中央军、黔军）从不同方向向你靠拢，撞上就开战，打完弹**战报卡片**（大捷 / 捷报 / 惨胜 / 失利 / 溃退）
- **随机事件** 遵义会议、娄山关大捷、打土豪分田地、敌机轰炸、断粮……共 **59 张**事件卡，支持条件触发与连续触发链
- **行军痕迹** 走过的路线留虚线轨迹，便于复盘
- **资源管理** 兵力 / 士气 / 补给三条线互相牵制

**胜负**：完成四渡 + 抵达皎平渡 = 胜利；兵力耗尽、或 30 回合内未完成 = 失败。

![游戏界面预览](docs/预览.jpg)

> 截图说明：底图为卫星影像（Esri World Imagery，页面右下角有署名）；把鼠标移到任意地点，会弹出该地的史实卡片。

---

## 二、怎么玩

### 玩家

直接双击 `index.html`，用任何现代浏览器打开即可，**不需要装任何东西、不需要起服务器**。

### 开发者

同样双击就行。如果需要本地服务器（例如后续要加载图片素材），可以：

```powershell
# 任选一种
npx serve .
python -m http.server 8000
```

### 自测（核心逻辑，无需浏览器）

```powershell
node tests/simulate.js
node tests/mapgraph.test.js
node tests/map-layout.test.js
node tests/battle-sim.js
```

四套测试全绿才算过：

- `simulate.js`：整体数据完整性 + 300 局最优路线胜率
- `mapgraph.test.js`：连通性、最短路 `shortestPath`、可达集 `reachableFrom`、`distance` / `stepToward`、渡河方向与异常连线容错（**25 项**）
- `map-layout.test.js`：20 个点的坐标、标签防遮挡与字段完整性（**8 项**）
- `battle-sim.js`：战斗结算、地形加成、整局平衡（每局约 4 次交战）

地图组两轮改动见 [`docs/地图组-第一轮报告.md`](docs/地图组-第一轮报告.md)、[`docs/地图组-第二轮报告.md`](docs/地图组-第二轮报告.md)；界面组见 [`docs/界面组-交互与适配报告.md`](docs/界面组-交互与适配报告.md)。

### 部署到公网（Netlify）

发布链路：**Gitee `master` → GitHub 镜像仓 → Netlify 自动构建**。合并进 master 后 1–5 分钟线上自动更新，
不再需要手动打包上传。一次性配置步骤见 [`docs/部署与自动发布.md`](docs/部署与自动发布.md)。

构建配置写在仓库根的 `netlify.toml`（`node scripts/build-dist.js` + 发布目录 `dist`），
与本地手动打包共用同一份逻辑：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-dist.ps1
```

它会生成 `dist/`（约 70 KB，14 个文件），结构为：

```
dist/
├─ index.html      ← 必须在根目录，平台靠它当首页
├─ styles/
└─ src/
```

本地预览不需要打包，直接起一个静态服务器即可（见上一节）。

> 兜底方案（镜像或 Netlify 故障时）：把 `dist` 文件夹拖进 <https://app.netlify.com/drop>（需先登录），
> 并在站点设置里确认访问控制为「公开」，否则外部访问会返回 401。
> `dist/` 是构建产物，已在 `.gitignore` 里，不入库。

线上地址：<https://siduchishuixiaoyouxiwangyeban.netlify.app>

---

## 三、目录结构

```
.
├─ index.html                游戏入口（唯一页面）
├─ styles/
│  ├─ main.css               设计变量、页面骨架、通用按钮    …… 成员 E
│  ├─ game.css               地图 / 节点 / 面板视觉          …… 成员 E
│  ├─ interface.css          行军痕迹、战斗反馈、窄屏适配    …… 成员 D
│  ├─ battle-report.css      战报弹窗样式                    …… 成员 C
│  ├─ place-card.css         地点事件卡样式                  …… 组长
│  └─ basemap.jpg            卫星底图（3040×2080，含暗角）   …… 组长
├─ src/
│  ├─ data/
│  │  ├─ map.data.js         节点（真实经纬度投影）、连线、河流、敌军  …… 成员 A
│  │  └─ events.data.js      事件卡纯数据（59 张）           …… 成员 B
│  ├─ core/
│  │  ├─ util.js             通用工具（随机、格式化）        …… 组长
│  │  ├─ state.js            游戏状态、日志、数值结算        …… 组长
│  │  ├─ mapgraph.js         图结构：邻接、距离、寻路        …… 成员 A
│  │  ├─ battle.js           战斗结算                       …… 成员 C
│  │  ├─ events.js           事件抽取、条件与触发链          …… 成员 B
│  │  └─ game.js             回合循环、敌人 AI              …… 组长
│  ├─ ui/
│  │  ├─ render.js           SVG 地图与 HUD 绘制            …… 成员 D
│  │  ├─ audio.js            WebAudio 合成音效              …… 成员 C
│  │  ├─ battle-report.js    战报弹窗                        …… 成员 C
│  │  └─ place-card.js       地点事件卡（悬停弹出）          …… 组长
│  └─ main.js                启动与交互接线                 …… 组长
├─ tests/
│  ├─ simulate.js            无浏览器逻辑自测（300 局）      …… 成员 E
│  ├─ battle-sim.js          战斗平衡自测                    …… 成员 C
│  ├─ mapgraph.test.js       图结构与最短路（25 项）         …… 成员 A
│  └─ map-layout.test.js     坐标与标签布局（8 项）          …… 成员 A
├─ netlify.toml              Netlify 构建与缓存配置          …… 组长
├─ scripts/build-dist.js     跨平台打包脚本                  …… 组长
└─ docs/                     玩法设计、开发分工、Gitee 配置说明
```

---

## 四、技术约定（很重要，改代码前先看）

1. **不使用 ES Module、不使用打包工具。**
   所有 JS 都是普通 `<script>`，按顺序加载，挂在全局 `Game` 命名空间下：

   ```js
   (function (G) {
     'use strict';
     G.Something = { /* ... */ };
   })(typeof window !== 'undefined' ? window : globalThis);
   ```

   原因：要求 `file://` 双击直接可玩，而 ES Module 在 `file://` 下会被 CORS 拦截。

2. **不要在 `data/*.js` 里写逻辑。** 纯数据文件只放数组和对象，方便非程序员同学维护。

3. **UI 只读状态。** `Render.draw(state)` 不得修改 `state`；所有状态变化都走 `Core` / `State` 的函数。

4. **改完必须跑一遍四套测试。** 至少跑 `node tests/simulate.js`（检查地图数据是否写错、最优路线是否仍能通关）；动了地图坐标或战斗数值时，`map-layout.test.js` / `battle-sim.js` 也必须一起跑。

5. **编码统一 UTF-8，换行 LF。** `.gitattributes` 已配置，别改成 CRLF。

---

## 五、六人分工

> 原则：**每人负责的文件互不重叠**，同时开工也不会在 Git 上打架。
> 分工不是围墙，跨文件改动请在 PR 里说清楚。

完整的**角色总表（含负责文件与核心任务）**已单独整理成 Word 文档，方便打印和交作业：
[`docs/六人分工表.docx`](docs/六人分工表.docx)

### 5.1 用大白话说

| 角色 | 实际在干什么 | 适合谁 |
| --- | --- | --- |
| 组长 | 把大家的东西拼起来，管回合怎么转、敌人怎么追、什么时候判定输赢 | 统筹能力强的人 |
| 成员 A · 地图 | 基本不写逻辑，主要是改数据、调位置：觉得两个地名挤在一起、想加一条小路，都是他 | 细心、对代码不熟也行 |
| 成员 B · 剧情 | **最不需要编程基础的一岗**：事件卡就是一个数组，照格式加史料和数字 | 爱查资料、文字好的人 |
| 成员 C · 战斗 | 负责"打赢了损失多少、打输了退到哪"，以及所有音效；想调难度主要动他 | 愿意啃数值和平衡的人 |
| 成员 D · 界面 | 地图怎么画、圆点怎么排、点击有没有反馈，要写 SVG 和 DOM | 技术活最重的一岗之一 |
| 成员 E · 视觉与测试 | 配色字号、手机上看会不会挤；维护 `node tests/simulate.js` 自检 | 审美在线、做事有条理的人 |

### 5.2 第一轮任务

| 角色 | 第一轮做什么 |
| --- | --- |
| 组长 | 评审合并所有 PR、维护 `docs/分工与进度.md` |
| 成员 A | 核对 20 个地点坐标是否美观、补地点历史说明、给寻路加测试 |
| 成员 B | 事件卡从 20 张扩到 30 张以上、加"连续断粮"类事件 |
| 成员 C | 加**战报弹窗**（打赢打输弹出来）、调 `BATTLE_CONST`、区分渡河音效 |
| 成员 D | 地图加"行军痕迹"、战斗震动反馈、手机端适配 |
| 成员 E | 统一配色字号、给地图加旧纸纹理、扩充自测用例 |

### 5.3 为什么这样分

- **真正需要写逻辑的只有 C 和 D**，A 和 B 是改数据、E 是调样式和加测试。
  如果强行六个人平均分核心代码，会出现三个人改同一个文件、PR 天天冲突。
- 每个人的文件都是**独立的一份**，改完跑 `node tests/simulate.js` 就能知道自己有没有改坏。
- 完整版分工（含接口约定、PR 自检清单）见 [docs/开发分工.md](docs/开发分工.md)。

---

## 六、协作方式

本项目使用 **分支开发 + Pull Request 申请 + 管理员评审** 的流程：

- 主分支 `master` 已设为**保护分支 + 评审模式**，任何人都不能直接推送
- 每位成员在 `feat/xxx` 分支上开发，完成后在 Gitee 发起 Pull Request
- 管理员评审通过后合并

详细规则见 [CONTRIBUTING.md](CONTRIBUTING.md)，设计细节见 [docs/玩法设计.md](docs/玩法设计.md)，进度见 [docs/分工与进度.md](docs/分工与进度.md)。

仓库地址：<https://gitee.com/zhuwj1221/siduchishuixiaoyouxiwangyeban>

---

## 七、许可

课程作业，仅供组内学习使用。历史内容参考公开党史军史资料。
