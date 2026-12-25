/* ===========================================================
   simulate.js —— 无浏览器的核心逻辑自测
   用法：node tests/simulate.js
   负责人：组长

   做三件事：
     1. 静态校验地图数据（连线是否引用了不存在的节点、是否有孤立点）
     2. 完整走一遍最优路线，确认"四渡 + 皎平渡"能通关
     3. 重复 300 局统计胜率，用于平衡性参考
   =========================================================== */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function loadCore() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = [
    'src/data/map.data.js',
    'src/data/events.data.js',
    'src/core/util.js',
    'src/core/state.js',
    'src/core/mapgraph.js',
    'src/core/battle.js',
    'src/core/events.js',
    'src/core/game.js'
  ];

  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
    vm.runInContext(code, sandbox, { filename: f });
  }
  return sandbox.Game;
}

/* 最优路线：遵义 → 沿赤水河东岸北上 → 西渡 → 东渡 → 回遵义 → 再西渡/东渡 → 南下云南 → 皎平渡 */
const BEST_PATH = [
  'renhuai', 'maotai', 'taipingdu', 'erlangtan', 'tucheng',
  'gulin',                          // 一渡（西）
  'taipingdu',                      // 二渡（东）
  'maotai', 'renhuai', 'zunyi',
  'renhuai', 'maotai',
  'gulin',                          // 三渡（西）
  'taipingdu',                      // 四渡（东）
  'maotai', 'renhuai', 'zunyi',
  'wujiang', 'guiyang', 'qujing', 'kunming', 'jiaopingdu'
];

let failures = 0;

function check(cond, msg) {
  if (cond) {
    console.log('  ✓ ' + msg);
  } else {
    console.log('  ✗ ' + msg);
    failures++;
  }
}

/* ---------------- 1. 数据校验 ---------------- */

console.log('\n[1] 地图数据校验');
const G = loadCore();
const nodes = G.Data.nodes;
const ids = new Set(nodes.map(n => n.id));

check(ids.size === nodes.length, '节点 id 无重复（共 ' + nodes.length + ' 个）');

let edgeOk = true;
for (const e of G.Data.edges) {
  const a = Array.isArray(e) ? e[0] : e.a;
  const b = Array.isArray(e) ? e[1] : e.b;
  if (!ids.has(a) || !ids.has(b)) {
    console.log('      连线引用了不存在的节点：' + a + ' - ' + b);
    edgeOk = false;
  }
}
check(edgeOk, '所有连线都指向已存在的节点（共 ' + G.Data.edges.length + ' 条）');

// 连通性：从起点能否走到每个节点
const unreachable = nodes.filter(n => n.id !== G.Data.startNode &&
  G.MapGraph.distance(G.Data.startNode, n.id) === Infinity);
check(unreachable.length === 0,
  '从遵义可到达所有地点' + (unreachable.length ? '（不可达：' + unreachable.map(n => n.name).join('、') + '）' : ''));

check(G.MapGraph.distance(G.Data.startNode, G.Data.goalNode) > 0, '起点到皎平渡存在通路');

/* ---------------- 2. 路线可行性 ---------------- */

console.log('\n[2] 最优路线走查（固定随机种子，只验证能否完成四渡）');

// 用固定序列替换 Math.random，让结果可复现
function withFixedRandom(seed, fn) {
  const orig = Math.random;
  let i = 0;
  Math.random = () => {
    // 简单线性同余，制造稳定的伪随机
    i = (i * 1103515245 + 12345) % 2147483648;
    return ((i / 2147483648) + seed) % 1;
  };
  try { return fn(); } finally { Math.random = orig; }
}

let stepBlocked = null;
withFixedRandom(0.13, () => {
  G.Core.start();
  for (const next of BEST_PATH) {
    const r = G.Core.moveTo(next);
    if (!r.ok) { stepBlocked = { next, reason: r.reason }; break; }
  }
});

check(!stepBlocked, '最优路线每一步都合法' +
  (stepBlocked ? '（' + stepBlocked.next + '：' + stepBlocked.reason + '）' : ''));

const s = G.Core.state;
check(s.crossings === 4, '完成四渡（实际 ' + s.crossings + ' / 4）');
check(s.node === G.Data.goalNode, '抵达皎平渡（实际：' + s.node + '）');
check(s.status === 'win', '判定为胜利（实际：' + s.status + '）');
check(s.turn <= s.maxTurn, '在回合上限内完成（用了 ' + s.turn + ' / ' + s.maxTurn + ' 回合）');
check(s.troops > 0, '仍保有兵力（' + G.Util.fmt(s.troops) + ' 人）');
check(s.supply > 0, '补给未枯竭（剩余 ' + s.supply + '）');

/* ---------------- 3. 胜率统计 ---------------- */

console.log('\n[3] 平衡性抽样（同一路线跑 300 局）');

let wins = 0, troopSum = 0, turnSum = 0, supplySum = 0;
const reasons = {};

for (let k = 0; k < 300; k++) {
  const g = loadCore();
  g.Core.start();
  for (const next of BEST_PATH) {
    const r = g.Core.moveTo(next);
    if (!r.ok) break;
    if (g.Core.state.status !== 'playing') break;
  }
  const st = g.Core.state;
  if (st.status === 'win') wins++;
  else reasons[st.reason || st.status] = (reasons[st.reason || st.status] || 0) + 1;
  troopSum += st.troops;
  turnSum += st.turn;
  supplySum += st.supply;
}

const rate = ((wins / 300) * 100).toFixed(1);
console.log('  胜率：' + rate + '%（' + wins + '/300）');
console.log('  平均剩余兵力：' + G.Util.fmt(troopSum / 300) + ' 人');
console.log('  平均用时：' + (turnSum / 300).toFixed(1) + ' 回合');
console.log('  平均剩余补给：' + (supplySum / 300).toFixed(0));
if (Object.keys(reasons).length) {
  console.log('  失败原因分布：');
  for (const [k, v] of Object.entries(reasons)) console.log('    - ' + k + '：' + v);
}

check(wins > 0, '按最优路线存在通关可能');
check(Number(rate) > 55, '最优路线胜率不偏低（' + rate + '%，目标 >55%）');

/* ---------------- 汇总 ---------------- */

console.log('\n' + (failures === 0 ? '全部检查通过 ✓' : failures + ' 项检查未通过 ✗'));
process.exit(failures === 0 ? 0 : 1);
