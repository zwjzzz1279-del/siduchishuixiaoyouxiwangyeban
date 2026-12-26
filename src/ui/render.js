/* ===========================================================
   render.js —— 地图与界面的绘制
   负责人：成员 E（界面组）

   约定：
     · 只读 Core.state，不修改它
     · 每次行动后调用 Game.Render.draw(state) 全量重绘（节点少，性能足够）
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};
  var SVGNS = 'http://www.w3.org/2000/svg';

  var els = {};
  var onClickNode = null;

  /* ---------------- 小工具 ---------------- */

  function $(id) { return document.getElementById(id); }

  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          e.setAttribute(k, attrs[k]);
        }
      }
    }
    if (parent) parent.appendChild(e);
    return e;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /** 折线平滑：返回 SVG path d 属性 */
  function smoothPath(pts) {
    if (!pts || pts.length < 2) return '';
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = (pts[i][0] + pts[i + 1][0]) / 2;
      var my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += ' Q' + pts[i][0] + ',' + pts[i][1] + ' ' + mx + ',' + my;
    }
    var last = pts[pts.length - 1];
    d += ' L' + last[0] + ',' + last[1];
    return d;
  }

  var TYPE_NAME = { city: '城市', town: '城镇', ford: '渡口', pass: '关隘' };

  /* ---------------- 地图 ---------------- */

  function drawRivers() {
    var layer = els.river;
    clear(layer);
    var rivers = (G.Data && G.Data.rivers) || [];
    rivers.forEach(function (r) {
      var d = smoothPath(r.points);
      // 底下一层浅色描边当"光晕"，上面一层实色蓝，卫星图上也能一眼看出来
      svg('path', { d: d, 'class': 'river-halo' }, layer);
      svg('path', { d: d, 'class': 'river' }, layer);
      if (r.labelAt) {
        var t = svg('text', {
          x: r.labelAt.x,
          y: r.labelAt.y,
          'class': 'river-label',
          transform: 'rotate(' + (r.labelAt.rotate || 0) + ' ' + r.labelAt.x + ' ' + r.labelAt.y + ')'
        }, layer);
        t.textContent = r.name;
      }
    });
  }

  function drawEdges(state) {
    var layer = els.edge;
    clear(layer);

    G.MapGraph.allEdges().forEach(function (e) {
      var a = G.MapGraph.getNode(e.a);
      var b = G.MapGraph.getNode(e.b);
      if (!a || !b) return;
      svg('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        'class': e.river ? 'edge edge-river' : 'edge'
      }, layer);
    });
  }

  function drawNodes(state) {
    var layer = els.node;
    clear(layer);

    var reachable = {};
    if (state && state.status === 'playing') {
      G.MapGraph.neighbors(state.node).forEach(function (id) { reachable[id] = true; });
    }

    G.MapGraph.allNodes().forEach(function (n) {
      var cls = 'node-group';
      if (state && state.node === n.id) cls += ' node-current';
      if (reachable[n.id]) cls += ' node-reachable';
      if (state && G.MapGraph.enemyTroopsAt(n.id, state) > 0) cls += ' node-hostile';

      var g = svg('g', { 'class': cls, 'data-id': n.id }, layer);

      var r = n.type === 'city' ? 9 : (n.type === 'ford' ? 6.5 : 7);
      svg('circle', {
        cx: n.x, cy: n.y, r: r,
        'class': 'node-dot node-' + n.type
      }, g);

      // 渡口加一圈金环，突出"渡河点"
      if (n.type === 'ford') {
        svg('circle', {
          cx: n.x, cy: n.y, r: r + 4,
          fill: 'none',
          stroke: '#c9a227',
          'stroke-width': 1,
          opacity: 0.55
        }, g);
      }

      // 标签位置由数据决定（label.dx/dy/anchor），保证真实经纬度下也不互相压字
      var lb = n.label || { dx: 5, dy: 4, anchor: 'start' };
      var label = svg('text', {
        x: n.x + r + lb.dx,
        y: n.y + lb.dy,
        'text-anchor': lb.anchor,
        'class': 'node-label'
      }, g);
      label.textContent = n.name;

      // 悬停时在屏幕中央弹出"地点事件卡"（替代原生 tooltip）
      g.setAttribute('aria-label', n.name + '（' + (TYPE_NAME[n.type] || '') + '）');
      g.addEventListener('mouseenter', function () {
        if (G.PlaceCard) G.PlaceCard.show(n);
      });
      g.addEventListener('mouseleave', function () {
        if (G.PlaceCard) G.PlaceCard.hide();
      });
      g.addEventListener('touchstart', function () {
        if (G.PlaceCard) G.PlaceCard.flash(n, 2600);
      }, { passive: true });

      if (reachable[n.id]) {
        g.addEventListener('click', function () {
          if (onClickNode) onClickNode(n.id);
        });
      }
    });
  }

  function drawUnits(state) {
    var layer = els.unit;
    clear(layer);
    if (!state) return;

    // 敌军
    state.enemies.forEach(function (e) {
      if (!e.alive) return;
      var n = G.MapGraph.getNode(e.node);
      if (!n) return;

      var g = svg('g', { 'class': 'unit-group' }, layer);
      svg('circle', {
        cx: n.x - 13, cy: n.y - 11, r: 6.5, 'class': 'unit-blue'
      }, g);
      var t = svg('text', {
        x: n.x - 13, y: n.y - 11, 'class': 'unit-label',
        'dominant-baseline': 'central'
      }, g);
      t.textContent = '敌';

      var title = svg('title', {}, g);
      title.textContent = e.name + '\n兵力 ' + G.Util.fmt(e.troops) + ' 人';
    });

    // 红军
    var here = G.MapGraph.getNode(state.node);
    if (here) {
      var rg = svg('g', { 'class': 'unit-group' }, layer);
      var star = svg('polygon', {
        points: starPoints(here.x + 2, here.y - 16, 8, 3.6),
        'class': 'unit-red'
      }, rg);
      var title2 = svg('title', {}, rg);
      title2.textContent = '中央红军\n兵力 ' + G.Util.fmt(state.troops) + ' 人';
      void star;
    }
  }

  /** 五角星顶点 */
  function starPoints(cx, cy, outer, inner) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var r = (i % 2 === 0) ? outer : inner;
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + Math.cos(ang) * r).toFixed(2) + ',' + (cy + Math.sin(ang) * r).toFixed(2));
    }
    return pts.join(' ');
  }

  /* ---------------- 侧边栏 ---------------- */

  function setBar(id, value, max) {
    var bar = $(id);
    if (!bar) return;
    bar.style.width = Math.max(0, Math.min(100, (value / max) * 100)) + '%';
  }

  function setStat(id, value, delta) {
    var e = $(id);
    if (!e) return;
    e.textContent = G.Util.fmt(value);
    e.classList.remove('up', 'down');
    if (delta > 0) e.classList.add('up');
    else if (delta < 0) e.classList.add('down');
  }

  function drawHud(state) {
    var d = state.lastEffects || {};

    setStat('stat-troops', state.troops, d.troops);
    setStat('stat-morale', state.morale, d.morale);
    setStat('stat-supply', state.supply, d.supply);

    setBar('bar-troops', state.troops, G.Data.initial.troops);
    setBar('bar-morale', state.morale, 100);
    setBar('bar-supply', state.supply, 200);

    var badge = $('turn-badge');
    if (badge) badge.textContent = '第 ' + state.turn + ' / ' + state.maxTurn + ' 回合';

    // 四渡进度
    var ol = $('crossing-list');
    if (ol) {
      var next = G.State.nextCrossingDir(state);
      Array.prototype.forEach.call(ol.children, function (li, i) {
        var step = i + 1;
        li.classList.remove('done', 'next');
        var span = li.querySelector('span');
        if (step <= state.crossings) {
          li.classList.add('done');
          var rec = state.crossingLog[step - 1];
          span.textContent = rec
            ? (rec.dir === 'west' ? '西渡' : '东渡') + ' · 第' + rec.turn + '回合'
            : '已完成';
        } else {
          span.textContent = (step === state.crossings + 1 && next) ? '下一步' : '待完成';
          if (step === state.crossings + 1 && next) li.classList.add('next');
        }
      });
    }

    var goal = $('crossing-goal');
    if (goal) {
      if (state.crossings >= 4) {
        goal.textContent = '四渡完成！立即前往皎平渡，北渡金沙江。';
      } else {
        goal.textContent = '目标：完成四渡后，抵达皎平渡北渡金沙江（下一步应' +
          (G.State.nextCrossingDir(state) === 'west' ? '西渡' : '东渡') + '赤水）。';
      }
    }

    // 日志（最新在上）
    var ul = $('log');
    if (ul) {
      clearEl(ul);
      var items = state.log.slice(-40).reverse();
      items.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'lg-' + item.type;
        li.textContent = item.text;
        ul.appendChild(li);
      });
    }

    // 提示
    var hint = $('map-hint');
    if (hint) {
      if (state.status !== 'playing') {
        hint.textContent = '本局结束';
      } else {
        var foes = G.MapGraph.enemyTroopsAt(state.node, state);
        hint.textContent = foes > 0 ? '驻地附近有敌军，注意避实就虚' : '点击高亮地点行军';
      }
    }
  }

  function clearEl(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* ---------------- 对外接口 ---------------- */

  var Render = {

    init: function (options) {
      els.river = $('layer-river');
      els.edge = $('layer-edge');
      els.node = $('layer-node');
      els.unit = $('layer-unit');
      onClickNode = (options && options.onClickNode) || null;
    },

    draw: function (state) {
      if (!els.river) return;
      drawRivers();
      drawEdges(state);
      drawNodes(state);
      drawUnits(state);
      drawHud(state);
    },

    /** 供外部高亮用（暂未使用，预留） */
    setClickHandler: function (fn) { onClickNode = fn; }
  };

  G.Render = Render;

})(typeof window !== 'undefined' ? window : globalThis);
