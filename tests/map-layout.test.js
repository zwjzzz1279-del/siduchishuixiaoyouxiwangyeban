/* ===========================================================
   map-layout.test.js —— 地图坐标与标签布局的回归测试
   用法：node tests/map-layout.test.js
   负责人：成员 A（地图）

   不启动浏览器，按 render.js 的绘制规则估算 12px 中文标签的
   包围盒，提前发现坐标改动造成的遮挡。

   说明：这是偏保守的几何近似，不是像素级截图比对；
   旋转的河名标签和道路压字仍以人工看图为准。
   =========================================================== */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const VIEW_W = 760;
const VIEW_H = 520;
const LABEL_FONT = 12;        // game.css: .node-label font-size
const LABEL_ASCENT = 11;
const LABEL_DESCENT = 3;
const LABEL_OFFSET = 5;       // render.js: x = n.x + r + 5, y = n.y + 4
const SAFE_GAP = 2;           // 要求的最小留白（px）

const sandbox = { console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/map.data.js'), 'utf8'), sandbox, { filename: 'src/data/map.data.js' });
const D = sandbox.Game.Data;
const nodes = D.nodes;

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

/* ---------- 与 render.js / game.css 同步的几何近似 ---------- */

function dotRadius(n) {
  return n.type === 'city' ? 9 : (n.type === 'ford' ? 6.5 : 7);
}

function labelRect(n) {
  const lb = n.label || { dx: LABEL_OFFSET, dy: 4, anchor: 'start' };
  const x = n.x + dotRadius(n) + lb.dx;
  const width = Array.from(n.name).length * LABEL_FONT; // 中文全角字宽约等于字号
  const left = lb.anchor === 'end' ? x - width
    : lb.anchor === 'middle' ? x - width / 2
      : x;
  const baseline = n.y + lb.dy;
  return {
    x0: left,
    y0: baseline - LABEL_ASCENT,
    x1: left + width,
    y1: baseline + LABEL_DESCENT
  };
}

/** 节点可见范围：圆点 + 渡口金环 + 描边余量 */
function nodeCircle(n) {
  return {
    cx: n.x,
    cy: n.y,
    r: dotRadius(n) + (n.type === 'ford' ? 4 : 0) + 1
  };
}

/** 兵种标记压在任意节点上时可能占据的范围（取偏大的值） */
function unitMarkers(n) {
  return [
    { kind: '敌军蓝色圆标', cx: n.x - 13, cy: n.y - 11, r: 7.25 },
    { kind: '红军五角星', cx: n.x + 2, cy: n.y - 16, r: 9 }
  ];
}

function rectGap(a, b) {
  const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0);
  const dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
  return Math.hypot(dx, dy);
}

function circleRectGap(c, r) {
  const nx = Math.max(r.x0, Math.min(c.cx, r.x1));
  const ny = Math.max(r.y0, Math.min(c.cy, r.y1));
  return Math.hypot(c.cx - nx, c.cy - ny) - c.r;
}

function describeGap(labelNode, other) {
  return labelNode.name + ' 标签 / ' + other;
}

/* ---------------- 1. 坐标与标签布局 ---------------- */

console.log('\n[1] 坐标与标签布局（按 760 × 520 viewBox）');

test('20 个节点齐全，坐标都是 viewBox 内的数字', function () {
  equal(nodes.length, 20, '节点数');
  for (const n of nodes) {
    assert(typeof n.x === 'number' && isFinite(n.x), n.name + ' x 非数字');
    assert(typeof n.y === 'number' && isFinite(n.y), n.name + ' y 非数字');
    const r = dotRadius(n) + (n.type === 'ford' ? 4 : 0);
    assert(n.x - r >= 0 && n.x + r <= VIEW_W, n.name + ' 圆点越出画布左右边界');
    assert(n.y - r >= 0 && n.y + r <= VIEW_H, n.name + ' 圆点越出画布上下边界');
  }
});

test('所有地点两两不重合，圆点之间至少间隔 30px', function () {
  let minimum = { gap: Infinity, pair: '' };
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap < minimum.gap) minimum = { gap: gap, pair: a.name + '—' + b.name };
      assert(!(a.x === b.x && a.y === b.y), a.name + ' 与 ' + b.name + ' 坐标完全重合');
    }
  }
  assert(minimum.gap >= 30, '最近的点对 ' + minimum.pair + ' 仅相距 ' + minimum.gap.toFixed(1) + 'px');
});

test('所有文字标签完整落在 viewBox 内（留 4px 边距）', function () {
  const problems = [];
  for (const n of nodes) {
    const r = labelRect(n);
    if (r.x0 < 4 || r.y0 < 4 || r.x1 > VIEW_W - 4 || r.y1 > VIEW_H - 4) {
      problems.push(n.name + ' ' + JSON.stringify(r));
    }
  }
  assert(problems.length === 0, problems.join('；'));
});

test('20 个地点标签两两不重叠（保守留白 ≥ 2px）', function () {
  const problems = [];
  let closest = { gap: Infinity, pair: '' };
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const gap = rectGap(labelRect(nodes[i]), labelRect(nodes[j]));
      if (gap < closest.gap) closest = { gap: gap, pair: nodes[i].name + '—' + nodes[j].name };
      if (gap < SAFE_GAP) problems.push(nodes[i].name + ' / ' + nodes[j].name + ' 间距 ' + gap.toFixed(1));
    }
  }
  assert(problems.length === 0, problems.join('；') + '（最近：' + closest.pair + ' ' + closest.gap.toFixed(1) + 'px）');
});

test('文字标签不压到其他地点的圆点、渡口金环', function () {
  const problems = [];
  for (const labelNode of nodes) {
    for (const other of nodes) {
      if (other === labelNode) continue; // 标签本来就在自己圆点右侧
      const gap = circleRectGap(nodeCircle(other), labelRect(labelNode));
      if (gap < SAFE_GAP) problems.push(describeGap(labelNode, other.name + ' 圆点') + ' 间距 ' + gap.toFixed(1));
    }
  }
  assert(problems.length === 0, problems.join('；'));
});

test('任意地点成为红军/敌军驻地时，星标和敌军圆标都不遮字', function () {
  const problems = [];
  let closest = { gap: Infinity, what: '' };
  for (const labelNode of nodes) {
    for (const host of nodes) {
      for (const marker of unitMarkers(host)) {
        const gap = circleRectGap(marker, labelRect(labelNode));
        const what = labelNode.name + ' 标签 / ' + host.name + ' 处的' + marker.kind;
        if (gap < closest.gap) closest = { gap: gap, what: what };
        if (gap < SAFE_GAP) problems.push(what + ' 间距 ' + gap.toFixed(1));
      }
    }
  }
  assert(problems.length === 0, problems.join('；') + '（最近：' + closest.what + ' ' + closest.gap.toFixed(1) + 'px）');
});

/* ---------------- 2. 数据字段 ---------------- */

console.log('\n[2] 地点说明与字段完整性');

test('每个地点都有 id / name / x / y / type / bank / supply / note', function () {
  const types = new Set(['city', 'town', 'ford', 'pass']);
  const banks = new Set(['east', 'west', 'south']);
  for (const n of nodes) {
    for (const key of ['id', 'name', 'x', 'y', 'type', 'bank', 'supply', 'note']) {
      assert(Object.prototype.hasOwnProperty.call(n, key), n.id + ' 缺少字段 ' + key);
    }
    assert(typeof n.id === 'string' && n.id.length > 0, 'id 必须是非空字符串');
    assert(typeof n.name === 'string' && n.name.length >= 2, n.id + ' name 长度不足');
    assert(types.has(n.type), n.id + ' 的 type 非法：' + n.type);
    assert(banks.has(n.bank), n.id + ' 的 bank 非法：' + n.bank);
    assert(typeof n.supply === 'number' && n.supply >= 0, n.id + ' 的 supply 非法');
  }
});

test('20 条历史说明均已扩充：含换行、1935 年且有足够信息量', function () {
  const problems = [];
  for (const n of nodes) {
    if (typeof n.note !== 'string') { problems.push(n.id + ' note 不是字符串'); continue; }
    if (n.note.length < 45) problems.push(n.name + ' note 仅 ' + n.note.length + ' 字');
    if (!n.note.includes('\n')) problems.push(n.name + ' note 没有分行');
    if (!n.note.includes('1935')) problems.push(n.name + ' note 未写年份');
  }
  assert(problems.length === 0, problems.join('；'));
});

/* ---------------- 汇总 ---------------- */

console.log('\n' + (failed.length === 0
  ? '全部检查通过 ✓（' + passed + ' 项）'
  : failed.length + ' 项检查未通过 ✗，通过 ' + passed + ' 项'));
process.exit(failed.length === 0 ? 0 : 1);
