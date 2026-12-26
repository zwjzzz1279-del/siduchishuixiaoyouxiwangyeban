/* ===========================================================
   mapgraph.test.js —— mapgraph.js 的无浏览器单元测试
   用法：node tests/mapgraph.test.js
   负责人：成员 A（地图）

   覆盖：
     1. 索引、对称邻接与连通性（含原型键等非法 id）
     2. shortestPath / reachableFrom 的路线与可达语义
     3. stepToward 与 distance 的最短路一致性（对全部有序点对）
     4. 渡河方向判定与只读约定
     5. 重复边、自环、未知端点与 rebuild 的容错
   =========================================================== */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function loadGame(mutate, warnings) {
  const sandbox = {
    console: warnings
      ? { warn: function () {
          warnings.push(Array.prototype.slice.call(arguments).join(' '));
        } }
      : console
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const f of ['src/data/map.data.js', 'src/core/mapgraph.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  }
  if (typeof mutate === 'function') {
    mutate(sandbox.Game);
    sandbox.Game.MapGraph.rebuild();
  }
  return sandbox.Game;
}

let passed = 0;
const failed = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed.push(name);
    console.log('  ✗ ' + name);
    console.log('      ' + err.message);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}

function equal(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error((msg ? msg + '：' : '') + '期望 ' + String(expected) + '，实际 ' + String(actual));
  }
}

function sameArray(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error((msg ? msg + '：' : '') + '期望 ' + e + '，实际 ' + a);
}

const G = loadGame();
const D = G.Data;
const M = G.MapGraph;
const nodes = M.allNodes();
const ids = nodes.map(function (n) { return n.id; });

/* ---------------- 1. 索引与连通性 ---------------- */

console.log('\n[1] 索引、邻接与连通性');

test('共 20 个地点，id 无重复', function () {
  equal(nodes.length, 20, '地点数');
  equal(new Set(ids).size, nodes.length, '去重后的 id 数');
  for (const id of ids) assert(M.getNode(id) === nodes.find(function (n) { return n.id === id; }), 'getNode 应返回原始节点：' + id);
  equal(M.getNode('__no_such_node__'), null, '未知 id');
});

test('所有连线都引用存在的节点，共 28 条', function () {
  const raw = D.edges;
  equal(raw.length, 28, '数据边数');
  equal(M.allEdges().length, raw.length, '索引边数');
  for (const x of raw) {
    const a = Array.isArray(x) ? x[0] : x.a;
    const b = Array.isArray(x) ? x[1] : x.b;
    assert(M.getNode(a) && M.getNode(b), '连线引用了不存在的节点：' + a + ' - ' + b);
  }
});

test('没有自环、重复边或反向重复边', function () {
  const seen = new Set();
  for (const e of M.allEdges()) {
    assert(e.a !== e.b, '自环：' + e.a);
    const key = [e.a, e.b].sort().join('|');
    assert(!seen.has(key), '重复边：' + e.a + ' - ' + e.b);
    seen.add(key);
  }
  equal(seen.size, M.allEdges().length, '无向边数');
});

test('邻接表对称，邻接项总数 = 2 × 边数', function () {
  let degreeSum = 0;
  for (const e of M.allEdges()) {
    assert(M.connected(e.a, e.b), '正向相邻缺失：' + e.a + ' - ' + e.b);
    assert(M.connected(e.b, e.a), '反向相邻缺失：' + e.b + ' - ' + e.a);
    assert(M.neighbors(e.a).includes(e.b), '邻接表 a 缺 b：' + e.a + ' - ' + e.b);
    assert(M.neighbors(e.b).includes(e.a), '邻接表 b 缺 a：' + e.b + ' - ' + e.a);
  }
  for (const id of ids) degreeSum += M.neighbors(id).length;
  equal(degreeSum, M.allEdges().length * 2, '邻接项总数');
});

test('从遵义出发可到达全部 20 个地点', function () {
  const unreachable = ids.filter(function (id) { return M.distance(D.startNode, id) === Infinity; });
  equal(unreachable.join(','), '', '不可达地点');
});

test('原型键不会被误认成地点，所有查询都安全返回空结果', function () {
  for (const key of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    equal(M.getNode(key), null, 'getNode(' + key + ')');
    equal(M.edge(key, 'zunyi'), null, 'edge(' + key + ', zunyi)');
    equal(M.connected(key, 'zunyi'), false, 'connected(' + key + ', zunyi)');
    equal(M.distance(key, 'zunyi'), Infinity, 'distance(' + key + ', zunyi)');
    equal(M.stepToward(key, 'zunyi'), null, 'stepToward(' + key + ', zunyi)');
    sameArray(M.shortestPath(key, 'zunyi'), [], 'shortestPath(' + key + ', zunyi)');
    sameArray(M.reachableFrom(key), [], 'reachableFrom(' + key + ')');
  }
  equal(M.connected('zunyi', 'constructor'), false, '目标为原型键');
});

test('全部 20 个地点都能抵达皎平渡', function () {
  const unreachable = ids.filter(function (id) { return M.distance(id, D.goalNode) === Infinity; });
  equal(unreachable.join(','), '', '无法抵达终点的地点');
});

test('最短距离符合当前地图（遵义—皎平渡 = 5 步）', function () {
  const expected = {
    chishui: 4, yuanhou: 3, tucheng: 4, erlangtan: 4, taipingdu: 3, maotai: 2,
    renhuai: 1, zunyi: 0, loushanguan: 1, tongzi: 2, wujiang: 1, guiyang: 2,
    xuyong: 4, gulin: 3, zhaxi: 4, zhenxiong: 5, bijie: 4, qujing: 3,
    kunming: 4, jiaopingdu: 5
  };
  for (const id of ids) equal(M.distance(D.startNode, id), expected[id], '遵义 → ' + id);
  equal(M.distance('zunyi', D.goalNode), 5, '遵义 → 皎平渡');
});

test('无向图距离对称、自身为 0，未知节点为 Infinity', function () {
  for (const a of ids) {
    equal(M.distance(a, a), 0, a + ' → 自身');
    for (const b of ids) equal(M.distance(a, b), M.distance(b, a), a + ' ↔ ' + b);
  }
  equal(M.distance('zunyi', '__no_such_node__'), Infinity, '未知终点');
  equal(M.distance('__no_such_node__', 'zunyi'), Infinity, '未知起点');
  equal(M.distance('__no_such_node__', '__no_such_node__'), Infinity, '起终点均未知');
});

test('查询为只读：neighbors 返回副本，不篡改数据', function () {
  const snapshot = JSON.stringify({ nodes: D.nodes, edges: M.allEdges() });
  const list = M.neighbors('zunyi');
  list.push('tampered');
  assert(!M.neighbors('zunyi').includes('tampered'), '外部修改返回值污染了邻接表');
  equal(JSON.stringify({ nodes: D.nodes, edges: M.allEdges() }), snapshot, '查询后数据快照');
});

test('edge 与 allEdges 返回副本，改写返回值不会污染索引', function () {
  const snapshot = JSON.stringify(M.allEdges());
  const one = M.edge('zunyi', 'renhuai');
  one.to = 'guiyang';
  one.river = true;
  equal(M.edge('zunyi', 'renhuai').to, 'renhuai', 'edge().to');
  equal(M.isRiverCrossing('zunyi', 'renhuai'), false, '陆路不应变成渡河边');

  const list = M.allEdges();
  list[0].river = true;
  list[0].a = '__tampered__';
  list.length = 0;
  equal(M.allEdges().length, 28, '边数');
  equal(JSON.stringify(M.allEdges()), snapshot, '边数据快照');
});

/* ---------------- 2. shortestPath 与可达性 ---------------- */

console.log('\n[2] shortestPath 与可达性');

test('起终点相同返回单点，未知节点返回空路径', function () {
  sameArray(M.shortestPath('zunyi', 'zunyi'), ['zunyi'], '同一地点');
  sameArray(M.shortestPath('zunyi', '__no_such_node__'), [], '未知终点');
  sameArray(M.shortestPath('__no_such_node__', 'zunyi'), [], '未知起点');
  sameArray(M.shortestPath('__no_such_node__', '__no_such_node__'), [], '起终点均未知');
});

test('典型路线：遵义 → 皎平渡返回 5 步最短路线', function () {
  const path = M.shortestPath('zunyi', D.goalNode);
  sameArray(path, ['zunyi', 'wujiang', 'guiyang', 'qujing', 'kunming', 'jiaopingdu']);
  equal(path.length - 1, M.distance('zunyi', D.goalNode), '路线步数');
  for (let i = 0; i + 1 < path.length; i++) {
    assert(M.connected(path[i], path[i + 1]), '路线中不相邻：' + path[i] + ' → ' + path[i + 1]);
  }
});

test('全部 380 个有序点对：shortestPath 返回无重复的合法最短路', function () {
  const problems = [];
  let pairs = 0;
  for (const from of ids) {
    for (const goal of ids) {
      if (from === goal) continue;
      pairs++;
      const path = M.shortestPath(from, goal);
      const steps = M.distance(from, goal);
      if (!path.length) { problems.push(from + ' → ' + goal + '：空路径'); continue; }
      if (path[0] !== from || path[path.length - 1] !== goal) {
        problems.push(from + ' → ' + goal + '：端点不符 ' + JSON.stringify(path));
      }
      if (path.length !== steps + 1) {
        problems.push(from + ' → ' + goal + '：' + (path.length - 1) + ' 步 / 应为 ' + steps + ' 步');
      }
      if (new Set(path).size !== path.length) {
        problems.push(from + ' → ' + goal + '：路线重复经过节点 ' + JSON.stringify(path));
      }
      for (let i = 0; i + 1 < path.length; i++) {
        if (!M.connected(path[i], path[i + 1])) {
          problems.push(from + ' → ' + goal + '：' + path[i] + ' 与 ' + path[i + 1] + ' 不相邻');
        }
      }
    }
  }
  equal(pairs, 380, '有序点对数');
  assert(problems.length === 0, problems.slice(0, 5).join('；'));
});

test('reachableFrom：含自身、覆盖全图，且返回新数组', function () {
  const wanted = ids.slice().sort().join(',');
  for (const id of ids) {
    const reached = M.reachableFrom(id);
    equal(reached.length, nodes.length, id + ' 的可达地点数');
    equal(reached[0], id, id + ' 的可达集应包含自身');
    equal(reached.slice().sort().join(','), wanted, id + ' 的可达集');
  }
  const copy = M.reachableFrom(D.startNode);
  copy.push('__tampered__');
  equal(M.reachableFrom(D.startNode).length, nodes.length, '外部修改返回值后');
});

/* ---------------- 3. stepToward ---------------- */

console.log('\n[3] stepToward 寻路正确性');

test('from === goal、未知节点返回 null', function () {
  equal(M.stepToward('zunyi', 'zunyi'), null, '起终点相同');
  equal(M.stepToward('zunyi', '__no_such_node__'), null, '未知终点');
  equal(M.stepToward('__no_such_node__', 'zunyi'), null, '未知起点');
});

test('全部 380 个有序点对：返回相邻点且距离严格减 1', function () {
  const problems = [];
  let pairs = 0;
  for (const from of ids) {
    for (const goal of ids) {
      if (from === goal) continue;
      pairs++;
      const next = M.stepToward(from, goal);
      if (!next) { problems.push(from + ' → ' + goal + '：返回 null'); continue; }
      if (!M.connected(from, next)) problems.push(from + ' → ' + goal + '：' + next + ' 不相邻');
      const want = M.distance(from, goal) - 1;
      if (M.distance(next, goal) !== want) {
        problems.push(from + ' → ' + goal + '：走 ' + next + ' 后距离 ' + M.distance(next, goal) + '，应为 ' + want);
      }
      const path = M.shortestPath(from, goal);
      if (!path[1] || path[1] !== next) {
        problems.push(from + ' → ' + goal + '：stepToward=' + next + '，最短路下一站=' + path[1]);
      }
    }
  }
  equal(pairs, 380, '有序点对数');
  assert(problems.length === 0, problems.slice(0, 5).join('；'));
});

test('从任一点沿 stepToward 走，恰好用 distance 步到达目标', function () {
  const problems = [];
  for (const from of ids) {
    for (const goal of ids) {
      let cur = from;
      let steps = 0;
      while (cur !== goal && steps <= ids.length) {
        cur = M.stepToward(cur, goal);
        steps++;
      }
      const want = M.distance(from, goal);
      if (cur !== goal || steps !== want) problems.push(from + ' → ' + goal + '：' + steps + ' 步 / 应为 ' + want + ' 步');
    }
  }
  assert(problems.length === 0, problems.slice(0, 5).join('；'));
});

test('典型追击方向：桐梓 → 遵义第一步走娄山关', function () {
  equal(M.stepToward('tongzi', 'zunyi'), 'loushanguan');
  equal(M.stepToward('jiaopingdu', 'zunyi'), 'kunming');
  equal(M.stepToward('zunyi', 'jiaopingdu'), 'wujiang');
});

/* ---------------- 4. 渡河判定 ---------------- */

console.log('\n[4] 渡河方向与只读约定');

test('6 条渡河连线均为东岸↔西岸，方向判断互为镜像', function () {
  const riverEdges = M.allEdges().filter(function (e) { return e.river; });
  equal(riverEdges.length, 6, '渡河连线数');
  for (const e of riverEdges) {
    const a = M.getNode(e.a), b = M.getNode(e.b);
    const banks = [a.bank, b.bank].sort().join('|');
    equal(banks, 'east|west', e.a + ' - ' + e.b + ' 的两岸 bank');
    const forward = M.crossingDir(e.a, e.b);
    const backward = M.crossingDir(e.b, e.a);
    assert(forward === 'west' || forward === 'east', '非法渡河方向：' + forward);
    equal(backward, forward === 'west' ? 'east' : 'west', e.a + ' ↔ ' + e.b + ' 方向镜像');
    equal(M.isRiverCrossing(e.a, e.b), true, e.a + ' - ' + e.b + ' 应标记为渡河');
    equal(M.isRiverCrossing(e.b, e.a), true, '反向也应标记为渡河');
  }
});

test('非渡河连线不产生渡河方向', function () {
  const landEdges = M.allEdges().filter(function (e) { return !e.river; });
  equal(landEdges.length, 22, '陆路连线数');
  for (const e of landEdges) {
    equal(M.crossingDir(e.a, e.b), null, e.a + ' → ' + e.b);
    equal(M.crossingDir(e.b, e.a), null, e.b + ' → ' + e.a);
    equal(M.isRiverCrossing(e.a, e.b), false, e.a + ' - ' + e.b);
  }
  equal(M.crossingDir('zunyi', 'maotai'), null, '不相邻的两点');
});

test('示例：元厚 → 古蔺为西渡，反向为东渡', function () {
  equal(M.crossingDir('yuanhou', 'gulin'), 'west');
  equal(M.crossingDir('gulin', 'yuanhou'), 'east');
  equal(M.crossingDir('maotai', 'gulin'), 'west');
  equal(M.crossingDir('gulin', 'taipingdu'), 'east');
});

test('所有查询跑完后，节点与边数据保持不变', function () {
  const before = JSON.stringify({ nodes: D.nodes, edges: M.allEdges() });
  for (const a of ids) {
    for (const b of ids) {
      M.distance(a, b);
      M.shortestPath(a, b);
      M.reachableFrom(a);
      M.stepToward(a, b);
      M.crossingDir(a, b);
      M.edge(a, b);
    }
  }
  equal(JSON.stringify({ nodes: D.nodes, edges: M.allEdges() }), before, '查询前后数据快照');
});

/* ---------------- 5. 异常数据容错 ---------------- */

console.log('\n[5] 异常连线与 rebuild 容错');

test('重复边、反向重复边、自环和未知端点会被忽略并提示', function () {
  const warnings = [];
  const bad = loadGame(function (g) {
    g.Data.edges = [
      ['zunyi', 'renhuai'],
      ['renhuai', 'zunyi'],
      ['loushanguan', 'loushanguan'],
      ['zunyi', '__ghost__'],
      ['renhuai', 'loushanguan']
    ];
  }, warnings);
  const BM = bad.MapGraph;
  equal(BM.allEdges().length, 2, '规范化后的有效边数');
  equal(BM.allEdges().map(function (e) { return e.a + '-' + e.b; }).join(','),
    'zunyi-renhuai,renhuai-loushanguan', '有效边');
  sameArray(BM.neighbors('zunyi'), ['renhuai'], '遵义邻接');
  sameArray(BM.neighbors('loushanguan'), ['renhuai'], '娄山关邻接');
  equal(BM.distance('zunyi', 'loushanguan'), 2, '绕行距离');
  sameArray(BM.shortestPath('zunyi', 'loushanguan'),
    ['zunyi', 'renhuai', 'loushanguan'], '绕行路线');
  equal(warnings.length, 3, '应分别提示重复边、自环、未知端点');
});

test('rebuild 重新读取 G.Data：断开的节点不可达，孤立点也能正常查询', function () {
  const g = loadGame();
  const gM = g.MapGraph;
  g.Data.edges = [['zunyi', 'renhuai']];
  assert(gM.rebuild() === gM, 'rebuild 应返回 MapGraph 自身');
  equal(gM.allEdges().length, 1, '重建后的边数');
  sameArray(gM.shortestPath('renhuai', 'zunyi'), ['renhuai', 'zunyi'], '双向最短路');
  equal(gM.distance('zunyi', 'guiyang'), Infinity, '断开后的距离');
  sameArray(gM.shortestPath('zunyi', 'guiyang'), [], '断开后的路径');
  equal(gM.stepToward('zunyi', 'guiyang'), null, '断开后的下一步');
  sameArray(gM.reachableFrom('zunyi'), ['zunyi', 'renhuai'], '遵义所在连通分量');
  sameArray(gM.reachableFrom('guiyang'), ['guiyang'], '孤立点只可达自身');
  sameArray(gM.shortestPath('guiyang', 'guiyang'), ['guiyang'], '孤立点自身最短路径');
  sameArray(gM.neighbors('guiyang'), [], '孤立点无邻居');
});

/* ---------------- 汇总 ---------------- */

console.log('\n' + (failed.length === 0
  ? '全部检查通过 ✓（' + passed + ' 项）'
  : failed.length + ' 项检查未通过 ✗，通过 ' + passed + ' 项'));
process.exit(failed.length === 0 ? 0 : 1);
