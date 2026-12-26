/* ===========================================================
   battle-sim.js —— 战斗平衡自测（无浏览器）
   用法：node tests/battle-sim.js
   负责人：成员 C（战斗与音效）

   做四件事：
     1. 单场战斗矩阵：不同地形 × 不同敌军兵力，看我军胜率与伤亡率
     2. 攻坚 vs 遭遇：验证"地形只加成给据守的一方"确实生效
     3. 结算不变量：伤亡不为负、不超过兵力、败方必定掉士气
     4. 整局胜率：沿最优路线跑 300 局（和 simulate.js 同一条路线）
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
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  }
  return sandbox.Game;
}

const G = loadCore();
let failures = 0;

function check(cond, msg) {
  if (cond) {
    console.log('  ✓ ' + msg);
  } else {
    console.log('  ✗ ' + msg);
    failures++;
  }
}

const BEST_PATH = [
  'renhuai', 'maotai', 'taipingdu', 'erlangtan', 'tucheng',
  'gulin',
  'taipingdu',
  'maotai', 'renhuai', 'zunyi',
  'renhuai', 'maotai',
  'gulin',
  'taipingdu',
  'maotai', 'renhuai', 'zunyi',
  'wujiang', 'guiyang', 'qujing', 'kunming', 'jiaopingdu'
];

/* 固定红方状态：默认开局值 30000 人、士气 70、补给 150 */
function newState(nodeId, over) {
  const s = G.State.create();
  s.node = nodeId;
  if (over) Object.keys(over).forEach(k => { s[k] = over[k]; });
  return s;
}

/**
 * 跑 n 次单场战斗
 * @param nodeId   交战地点
 * @param enemyTroops 敌军兵力
 * @param mode     'attack' 攻坚 | 'defend' 遭遇
 * @param red      我军状态覆盖值（可选）
 */
function simulateFights(nodeId, enemyTroops, mode, red, n) {
  n = n || 400;
  let wins = 0, lossSum = 0, enemyLossSum = 0, rateSum = 0;

  for (let i = 0; i < n; i++) {
    const s = newState(mode === 'defend' ? nodeId : 'renhuai', red);
    const enemy = {
      id: 'x',
      name: '测试敌军',
      node: nodeId,
      troops: enemyTroops,
      alive: true
    };
    const f = G.Battle.resolve(s, enemy);
    if (f.win) wins++;
    lossSum += f.redLoss;
    enemyLossSum += f.enemyLoss;
    rateSum += f.redLoss / s.troops;
  }
  return {
    winRate: wins / n,
    avgLoss: lossSum / n,
    avgLossRate: rateSum / n,
    avgEnemyLoss: enemyLossSum / n
  };
}

function pct(v) { return (v * 100).toFixed(1) + '%'; }

/* ---------------- 1. 单场战斗矩阵 ---------------- */

console.log('\n[1] 单场战斗矩阵（我军 30000 / 士气 70 / 补给 150，各打 400 场）');
console.log('  地形            敌军兵力   我军胜率   平均伤亡   伤亡率   平均歼敌');

const TERRAINS = [
  { id: 'gulin', name: '古蔺（城镇）' },
  { id: 'maotai', name: '茅台（渡口）' },
  { id: 'zunyi', name: '遵义（城市）' },
  { id: 'loushanguan', name: '娄山关（关隘）' }
];
const TROOPS = [8000, 12000, 14000];

for (const t of TERRAINS) {
  for (const tr of TROOPS) {
    const r = simulateFights(t.id, tr, 'attack');
    console.log(
      '  ' + t.name.padEnd(14, '　') +
      String(tr).padStart(7) +
      pct(r.winRate).padStart(10) +
      G.Util.fmt(r.avgLoss).padStart(11) +
      pct(r.avgLossRate).padStart(9) +
      G.Util.fmt(r.avgEnemyLoss).padStart(10)
    );
  }
}

/* ---------------- 2. 攻坚 vs 遭遇 ---------------- */

console.log('\n[2] 地形是否只加成给据守方');

const MID = { troops: 18000, morale: 55, supply: 60 };

const atkPass = simulateFights('loushanguan', 12000, 'attack', MID);
const defPass = simulateFights('loushanguan', 12000, 'defend', MID);
console.log('  中期（18000 人 / 士气 55）娄山关，敌军 12000：');
console.log('    攻坚（敌军据险）胜率 ' + pct(atkPass.winRate) +
            '　我军据守（遭遇）胜率 ' + pct(defPass.winRate));
check(defPass.winRate > atkPass.winRate + 0.2, '同样的兵，据守关隘明显好打（地形只加给据守方）');
check(atkPass.winRate < 0.6, '中期硬撞关隘要吃大亏（' + pct(atkPass.winRate) + '）');

const fullPass = simulateFights('loushanguan', 14000, 'attack');
console.log('  满编（30000 人）攻坚娄山关 14000 人：胜率 ' + pct(fullPass.winRate) +
            '，平均伤亡率 ' + pct(fullPass.avgLossRate));
check(fullPass.winRate > 0.9, '满编攻坚关隘打得赢（' + pct(fullPass.winRate) + '）');
check(fullPass.avgLossRate > 0.10, '但赢得不轻松，一仗要掉一成以上（' + pct(fullPass.avgLossRate) + '）');

const atkCity = simulateFights('zunyi', 12000, 'attack', MID);
const atkTown = simulateFights('gulin', 12000, 'attack', MID);
console.log('  中期打 12000 人敌军：城市攻坚胜率 ' + pct(atkCity.winRate) +
            '，城镇攻坚胜率 ' + pct(atkTown.winRate));
check(atkCity.winRate <= atkTown.winRate + 0.001, '城市攻坚不比城镇攻坚轻松');

/* ---------------- 3. 结算不变量 ---------------- */

console.log('\n[3] 结算不变量（300 场随机抽查）');

let invariantOk = true;
let moraleOk = true;
let logOk = true;
for (let i = 0; i < 300; i++) {
  const s = newState('renhuai');
  s.troops = G.Util.randInt(800, 30000);
  s.morale = G.Util.randInt(0, 100);
  s.supply = G.Util.randInt(0, 150);
  const nodeId = TERRAINS[G.Util.randInt(0, 3)].id;
  const f = G.Battle.resolve(s, {
    id: 'y', name: '抽查敌军', node: nodeId, troops: G.Util.randInt(1000, 16000), alive: true
  });

  if (f.redLoss < 0 || f.redLoss > f.troopsBefore) invariantOk = false;
  if (f.enemyLoss < 0 || f.enemyLoss > f.enemyTroopsBefore) invariantOk = false;
  if (f.troopsAfter !== f.troopsBefore - f.redLoss) invariantOk = false;
  if (!f.win && f.moraleLoss !== G.Battle.CONST.defeatMoraleLoss) moraleOk = false;
  if (!s.battleLog || s.battleLog.length !== 1) logOk = false;
}
check(invariantOk, '伤亡始终在 [0, 兵力] 内，剩余兵力 = 兵力 - 伤亡');
check(moraleOk, '战败必定带士气损失（moraleLoss），胜利不带');
check(logOk, '每场战斗都写进 state.battleLog（战报弹窗靠它）');

/* ---------------- 4. 整局胜率 ---------------- */

console.log('\n[4] 整局平衡（最优路线 × 300 局）');

let wins = 0, troopSum = 0, turnSum = 0, battlesSum = 0, defeatCount = 0;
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
  battlesSum += (st.battleLog || []).length;
  defeatCount += (st.battleLog || []).filter(f => !f.win).length;
}

const rate = wins / 300;
console.log('  胜率：' + pct(rate) + '（' + wins + '/300）');
console.log('  平均剩余兵力：' + G.Util.fmt(troopSum / 300) + ' 人');
console.log('  平均用时：' + (turnSum / 300).toFixed(1) + ' 回合');
console.log('  平均交战次数：' + (battlesSum / 300).toFixed(2) + ' 次/局，其中失利 ' +
            (defeatCount / 300).toFixed(2) + ' 次');
if (Object.keys(reasons).length) {
  console.log('  失败原因分布：');
  for (const [k, v] of Object.entries(reasons)) console.log('    - ' + k + '：' + v);
}

check(rate > 0.90, '按历史最优路线基本能通关（' + pct(rate) + '，目标 >90%）');
check(troopSum / 300 > 12000, '通关后仍有像样的兵力（' + G.Util.fmt(troopSum / 300) + '，不至于打赢了也废了）');
check(battlesSum / 300 > 0.5, '路上确实会打仗（' + (battlesSum / 300).toFixed(2) + ' 次/局），战斗不是摆设');

console.log('\n' + (failures === 0 ? '全部检查通过 ✓' : failures + ' 项检查未通过 ✗'));
process.exit(failures === 0 ? 0 : 1);
