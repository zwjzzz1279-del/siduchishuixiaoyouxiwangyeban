/* ===========================================================
   render.js —— SVG 地图、HUD 与交互反馈
   负责人：成员 D（界面）

   约定：
     · 只读 Core.state，不修改它；行军痕迹只记在界面模块自己的闭包里
     · 每次行动后调用 Game.Render.draw(state)，按状态增量识别「新走的一步」
       和「本回合新发生的战斗」，再全量重绘（节点少，性能足够）
     · 地点支持鼠标、触屏与键盘（Tab / Enter / 空格）；地图/单位均带 aria-label
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};
  var SVGNS = 'http://www.w3.org/2000/svg';
  var VIEW_W = 760;

  var els = {};
  var onClickNode = null;
  var liveRegion = null;
  var shakeTimer = null;
  var resizeTimer = null;
  var resizeBound = false;

  /* 界面自己的“观察记录”：不向 state 写任何字段。
     state 对象换新（重开一局）就清空；同一个 state 的 node 变了才记一段路。 */
  var trail = {
    state: null,
    lastNode: null,
    segments: [],        // [{ from, to, turn, fresh }]
    seenBattles: 0,
    lastBattleRef: null
  };

  /* ---------------- 小工具 ---------------- */

  function $(id) { return document.getElementById(id); }

  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) &&
            attrs[k] !== null && attrs[k] !== undefined) {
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

  function dotRadius(n) {
    return n.type === 'city' ? 9 : (n.type === 'ford' ? 6.5 : 7);
  }

  function fmtCount(n) {
    return (G.Util && G.Util.fmt) ? G.Util.fmt(n) : String(n);
  }

  function prefersReducedMotion() {
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /** 可移动目标集合（只读查询） */
  function reachableMap(state) {
    var out = Object.create(null);
    if (state && state.status === 'playing') {
      G.MapGraph.neighbors(state.node).forEach(function (id) { out[id] = true; });
    }
    return out;
  }

  /* ---------------- 观察状态增量 ---------------- */

  function observeState(state) {
    var obs = {
      isNew: false,
      moved: false,
      arrivedId: null,
      freshBattles: [],
      lastBattle: null
    };
    if (!state) return obs;

    var list = state.battleLog || [];
    var last = list.length ? list[list.length - 1] : null;

    if (trail.state !== state) {
      // 新开的一局（或首次绘制）：不把旧局的痕迹/战报带过来
      trail.state = state;
      trail.lastNode = state.node;
      trail.segments = [];
      trail.seenBattles = list.length;
      trail.lastBattleRef = last;
      obs.isNew = true;
      return obs;
    }

    for (var i = 0; i < trail.segments.length; i++) trail.segments[i].fresh = false;

    if (state.node && state.node !== trail.lastNode) {
      trail.segments.push({
        from: trail.lastNode,
        to: state.node,
        turn: state.turn,
        fresh: true
      });
      trail.lastNode = state.node;
      obs.moved = true;
      obs.arrivedId = state.node;
    }

    // battle.js 惰性创建 state.battleLog，每场战斗 push 一条；超过 50 条会从头裁掉
    if (list.length > trail.seenBattles) {
      obs.freshBattles = list.slice(trail.seenBattles);
    } else if (last && last !== trail.lastBattleRef) {
      var at = trail.lastBattleRef ? list.indexOf(trail.lastBattleRef) : -1;
      obs.freshBattles = at >= 0 ? list.slice(at + 1) : [last];
    }
    trail.seenBattles = list.length;
    trail.lastBattleRef = last;
    if (obs.freshBattles.length) obs.lastBattle = obs.freshBattles[obs.freshBattles.length - 1];

    return obs;
  }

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

  function drawEdges(state, reachable) {
    var layer = els.edge;
    clear(layer);
    var here = (state && state.status === 'playing') ? state.node : null;

    G.MapGraph.allEdges().forEach(function (e) {
      var a = G.MapGraph.getNode(e.a);
      var b = G.MapGraph.getNode(e.b);
      if (!a || !b) return;

      var cls = e.river ? 'edge edge-river' : 'edge';
      if (here && ((e.a === here && reachable[e.b]) ||
                   (e.b === here && reachable[e.a]))) {
        cls += ' edge-reachable';
      }

      svg('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        'class': cls,
        'data-from': e.a,
        'data-to': e.b
      }, layer);
    });
  }

  /** 已走过的每一步用淡金色虚线叠在原道路上；只绘制，不回写状态 */
  function drawTrail() {
    var layer = els.trail;
    if (!layer) return;
    clear(layer);

    trail.segments.forEach(function (seg, i) {
      var a = G.MapGraph.getNode(seg.from);
      var b = G.MapGraph.getNode(seg.to);
      if (!a || !b) return;

      var g = svg('g', {
        'class': 'trail-seg' + (seg.fresh ? ' trail-seg-new' : ''),
        'data-from': seg.from,
        'data-to': seg.to,
        'data-step': String(i + 1)
      }, layer);

      svg('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        'class': 'march-trail-halo'
      }, g);
      svg('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        'class': 'march-trail'
      }, g);
    });
  }

  /** 新发生的战斗：战斗地点扩散光环 + 留在旁边的虚线战痕（直到下一步行动） */
  function drawBattleFx(fights) {
    var layer = els.fx;
    if (!layer) return;
    clear(layer);
    if (!fights || !fights.length) return;

    // 同回合可能在同一个地点先攻坚、再遭遇；战痕只画一个，以最后一场的胜负定色
    var byNode = Object.create(null);
    var order = [];
    fights.forEach(function (fight) {
      if (!fight || !fight.nodeId) return;
      if (!byNode[fight.nodeId]) order.push(fight.nodeId);
      byNode[fight.nodeId] = fight;
    });

    order.forEach(function (nodeId) {
      var fight = byNode[nodeId];
      var n = G.MapGraph.getNode(nodeId);
      if (!n) return;

      var r = dotRadius(n);
      var tone = fight.win ? 'win' : 'lose';
      var g = svg('g', {
        'class': 'battle-fx battle-fx-' + tone,
        'data-node': n.id
      }, layer);

      svg('circle', {
        cx: n.x, cy: n.y, r: r + 9,
        'class': 'battle-mark'
      }, g);
      svg('circle', {
        cx: n.x, cy: n.y, r: r + 5,
        'class': 'battle-ring'
      }, g);
      svg('circle', {
        cx: n.x, cy: n.y, r: r + 5,
        'class': 'battle-ring battle-ring-delay'
      }, g);
      svg('circle', {
        cx: n.x, cy: n.y, r: Math.max(4, r - 1),
        'class': 'battle-flash'
      }, g);
    });
  }

  /** 本回合多场战斗的合计，用于图例提示和读屏播报 */
  function summarizeBattles(fights) {
    var sum = { count: 0, wins: 0, losses: 0, redLoss: 0, enemyLoss: 0 };
    (fights || []).forEach(function (f) {
      sum.count += 1;
      if (f.win) sum.wins += 1;
      else sum.losses += 1;
      sum.redLoss += f.redLoss || 0;
      sum.enemyLoss += f.enemyLoss || 0;
    });
    return sum;
  }

  function nodeA11yLabel(n, state, reachable, foes) {
    var text = n.name + '，' + (TYPE_NAME[n.type] || '地点');
    if (state && state.node === n.id) text += '，中央红军当前驻地';
    if (foes > 0) text += '，敌军驻守 ' + fmtCount(foes) + ' 人';

    if (state && state.status === 'playing') {
      text += reachable[n.id]
        ? '，与当前驻地相邻，可点击或按回车键行军至此'
        : '，不与当前驻地相邻，当前不可移动';
    } else {
      text += '，本局已结束';
    }
    return text;
  }

  function drawNodes(state, obs, reachable) {
    var layer = els.node;
    clear(layer);

    var battles = Object.create(null);
    obs.freshBattles.forEach(function (f) { if (f && f.nodeId) battles[f.nodeId] = f; });

    G.MapGraph.allNodes().forEach(function (n) {
      var current = !!(state && state.node === n.id);
      var interactive = !!reachable[n.id];
      var foes = (state && G.MapGraph.enemyTroopsAt) ? G.MapGraph.enemyTroopsAt(n.id, state) : 0;

      var cls = 'node-group';
      if (current) cls += ' node-current';
      if (interactive) cls += ' node-reachable';
      if (foes > 0) cls += ' node-hostile';
      if (obs.arrivedId === n.id) cls += ' node-arrived';
      if (battles[n.id]) cls += ' node-battle-site ' + (battles[n.id].win ? 'node-battle-win' : 'node-battle-lose');

      var g = svg('g', {
        'class': cls,
        'data-id': n.id,
        'role': interactive ? 'button' : 'img',
        'aria-label': nodeA11yLabel(n, state, reachable, foes),
        'aria-current': current ? 'location' : null,
        // 不可交互地点明确设为 -1：Chromium 会把带事件/ARIA 的 SVG g 也排进 Tab 序列
        'tabindex': interactive ? '0' : '-1'
      }, layer);

      var r = dotRadius(n);

      // 22px（viewBox 坐标）的透明命中圆：手机上不用精确点到小圆点也能行军/看点
      svg('circle', {
        cx: n.x, cy: n.y, r: 21,
        'class': 'node-hit'
      }, g);

      // 可移动地点外圈呼吸环，比只有绿色描边更醒目；压在底图道路之上、节点之下
      if (interactive) {
        svg('circle', {
          cx: n.x, cy: n.y, r: r + 6,
          'class': 'node-move-ring'
        }, g);
      }

      // 刚刚抵达时扩散两圈的落点反馈
      if (obs.arrivedId === n.id) {
        svg('circle', {
          cx: n.x, cy: n.y, r: r + 5,
          'class': 'node-arrival-ring'
        }, g);
      }

      svg('circle', {
        cx: n.x, cy: n.y, r: r,
        'class': 'node-dot node-' + n.type
      }, g);

      // 渡口加一圈金环，突出"渡河点"
      if (n.type === 'ford') {
        svg('circle', {
          cx: n.x, cy: n.y, r: r + 4,
          fill: 'none',
          stroke: '#f3ce68',
          'stroke-width': 1.4,
          opacity: 0.82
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
      g.addEventListener('mouseenter', function () {
        if (G.PlaceCard) G.PlaceCard.show(n);
      });
      g.addEventListener('mouseleave', function () {
        if (G.PlaceCard) G.PlaceCard.hide();
      });
      g.addEventListener('focus', function () {
        if (G.PlaceCard) G.PlaceCard.show(n);
      });
      g.addEventListener('blur', function () {
        if (G.PlaceCard) G.PlaceCard.hide();
      });
      g.addEventListener('touchstart', function () {
        if (G.PlaceCard) G.PlaceCard.flash(n, 2600);
      }, { passive: true });

      if (interactive) {
        g.addEventListener('click', function () {
          if (onClickNode) onClickNode(n.id);
        });
        g.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
            ev.preventDefault();
            if (onClickNode) onClickNode(n.id);
          }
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

      var g = svg('g', {
        'class': 'unit-group unit-enemy',
        'role': 'img',
        'aria-label': e.name + '，驻守' + n.name + '，兵力 ' + fmtCount(e.troops) + ' 人',
        'data-enemy-id': e.id
      }, layer);
      svg('circle', {
        cx: n.x - 13, cy: n.y - 11, r: 6.5, 'class': 'unit-blue'
      }, g);
      var t = svg('text', {
        x: n.x - 13, y: n.y - 11, 'class': 'unit-label',
        'dominant-baseline': 'central'
      }, g);
      t.textContent = '敌';

      var title = svg('title', {}, g);
      title.textContent = e.name + '\n兵力 ' + fmtCount(e.troops) + ' 人';
    });

    // 红军
    var here = G.MapGraph.getNode(state.node);
    if (here) {
      var rg = svg('g', {
        'class': 'unit-group unit-red-group',
        'role': 'img',
        'aria-label': '中央红军，驻守' + here.name + '，兵力 ' + fmtCount(state.troops) + ' 人'
      }, layer);
      var star = svg('polygon', {
        points: starPoints(here.x + 2, here.y - 16, 8, 3.6),
        'class': 'unit-red'
      }, rg);
      var title2 = svg('title', {}, rg);
      title2.textContent = '中央红军\n兵力 ' + fmtCount(state.troops) + ' 人';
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
    e.textContent = fmtCount(value);
    e.classList.remove('up', 'down');
    if (delta > 0) e.classList.add('up');
    else if (delta < 0) e.classList.add('down');
  }

  function drawHud(state, obs) {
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

    // 提示：上一场战斗的结果留在图例下方，直到玩家下达下一步行动
    var hint = $('map-hint');
    if (hint) {
      hint.classList.remove('hint-battle', 'hint-battle-win', 'hint-battle-lose', 'hint-battle-mixed');
      if (obs.freshBattles.length) {
        var sum = summarizeBattles(obs.freshBattles);
        if (sum.count === 1) {
          var b = obs.freshBattles[0];
          hint.textContent = '战报：' + (b.nodeName || '') + '战斗' + (b.win ? '获胜' : '失利') +
            '，我军伤亡 ' + fmtCount(b.redLoss) + ' 人';
        } else {
          hint.textContent = '战报：本回合交战 ' + sum.count + ' 次（' + sum.wins + ' 胜 ' +
            sum.losses + ' 负），我军共伤亡 ' + fmtCount(sum.redLoss) + ' 人';
        }
        hint.classList.add('hint-battle');
        hint.classList.add(sum.wins === 0 ? 'hint-battle-lose'
          : (sum.losses > 0 ? 'hint-battle-mixed' : 'hint-battle-win'));
      } else if (state.status !== 'playing') {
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

  /* ---------------- 读屏与键盘 ---------------- */

  function ensureLiveRegion() {
    if (liveRegion && liveRegion.parentNode) return liveRegion;
    if (!root.document) return null;
    liveRegion = $('map-sr-status');
    if (!liveRegion) {
      liveRegion = document.createElement('div');
      liveRegion.id = 'map-sr-status';
      liveRegion.className = 'sr-only';
      liveRegion.setAttribute('role', 'status');
      liveRegion.setAttribute('aria-live', 'polite');
      liveRegion.setAttribute('aria-atomic', 'true');
      document.body.appendChild(liveRegion);
    }
    return liveRegion;
  }

  function updateA11y(state, obs) {
    var here = G.MapGraph.getNode(state.node);
    var around = [];
    if (state.status === 'playing') {
      G.MapGraph.neighbors(state.node).forEach(function (id) {
        var n = G.MapGraph.getNode(id);
        if (n) around.push(n.name);
      });
    }

    var mapText = '四渡赤水行军地图。第 ' + state.turn + ' / ' + state.maxTurn + ' 回合。';
    if (here) mapText += '中央红军位于' + here.name + '。';
    mapText += state.status === 'playing'
      ? (around.length ? '可移动至：' + around.join('、') + '。' : '当前没有可移动的相邻地点。')
      : '本局已结束。';
    if (obs.lastBattle) {
      mapText += '最新战况：' + (obs.lastBattle.nodeName || '') + '战斗' +
        (obs.lastBattle.win ? '获胜' : '失利') + '。';
    }
    els.map.setAttribute('aria-label', mapText);

    var live = ensureLiveRegion();
    if (!live) return;
    var msg = '';
    if (obs.freshBattles.length) {
      var sum = summarizeBattles(obs.freshBattles);
      if (sum.count === 1) {
        var b = obs.freshBattles[0];
        msg = '第 ' + state.turn + ' 回合，' + (b.nodeName || '') + '发生战斗，我军' +
          (b.win ? '获胜' : '失利') + '，伤亡 ' + fmtCount(b.redLoss) + ' 人。';
      } else {
        msg = '第 ' + state.turn + ' 回合共发生 ' + sum.count + ' 次战斗，' + sum.wins + ' 胜 ' +
          sum.losses + ' 负，我军共伤亡 ' + fmtCount(sum.redLoss) + ' 人。';
      }
      if (here) msg += '中央红军现在' + here.name + '。';
      if (state.status !== 'playing') msg += state.reason || (state.status === 'win' ? '本局胜利。' : '本局失败。');
    } else if (obs.moved) {
      msg = '红军已行军至' + (here ? here.name : state.node) + '，第 ' + state.turn + ' 回合。';
      if (state.status !== 'playing') msg += state.reason || (state.status === 'win' ? '本局胜利。' : '本局失败。');
      else if (around.length) msg += '可移动至：' + around.join('、') + '。';
    } else if (obs.isNew) {
      msg = '新的一局开始。中央红军位于' + (here ? here.name : state.node) + '，可移动至：' +
        (around.join('、') || '无') + '。';
    }
    if (msg) live.textContent = msg;
  }

  /* ---------------- 小屏地图定位与动态效果 ---------------- */

  /** 窄屏地图是横向滚动容器：行动后把当前驻地滚到可视区域中间 */
  function centerMapOn(nodeId, instant) {
    if (!els.map || !els.map.parentNode) return;
    var n = G.MapGraph.getNode(nodeId);
    var box = els.map.parentNode;
    if (!n || box.scrollWidth <= box.clientWidth + 2) return;

    var r = els.map.getBoundingClientRect();
    var b = box.getBoundingClientRect();
    if (!r.width) return;

    var contentX = (r.left - b.left) + box.scrollLeft + (n.x / VIEW_W) * r.width;
    var max = box.scrollWidth - box.clientWidth;
    var target = Math.max(0, Math.min(max, contentX - box.clientWidth / 2));

    if (instant || prefersReducedMotion()) {
      box.scrollLeft = target;
    } else if (typeof box.scrollTo === 'function') {
      box.scrollTo({ left: target, behavior: 'smooth' });
    } else {
      box.scrollLeft = target;
    }
  }

  function triggerBattleShake() {
    if (!els.map) return;
    els.map.classList.remove('is-battle-shaking');
    void els.map.getBoundingClientRect();       // 重新触发同一段 CSS 动画
    els.map.classList.add('is-battle-shaking');
    if (shakeTimer) root.clearTimeout(shakeTimer);
    shakeTimer = root.setTimeout(function () {
      if (els.map) els.map.classList.remove('is-battle-shaking');
      shakeTimer = null;
    }, 650);
  }

  function ensureLayer(id, before) {
    var layer = $(id);
    if (layer) return layer;
    if (!els.edge || !els.edge.parentNode) return null;
    layer = svg('g', { id: id }, null);
    els.edge.parentNode.insertBefore(layer, before);
    return layer;
  }

  /* ---------------- 对外接口 ---------------- */

  var Render = {

    init: function (options) {
      els.map = $('map');
      els.river = $('layer-river');
      els.edge = $('layer-edge');
      els.fx = ensureLayer('layer-fx', $('layer-node'));
      els.trail = ensureLayer('layer-trail', els.fx || $('layer-node'));
      els.node = $('layer-node');
      els.unit = $('layer-unit');
      onClickNode = (options && options.onClickNode) || null;

      trail.state = null;
      trail.lastNode = null;
      trail.segments = [];
      trail.seenBattles = 0;
      trail.lastBattleRef = null;
      liveRegion = null;

      // 旧版 index 里图层还是 role=img 时，动态创建也能保证顺序/语义正确
      if (els.map && els.map.getAttribute('role') === 'img') {
        els.map.setAttribute('role', 'group');
      }

      if (!resizeBound && root.addEventListener) {
        resizeBound = true;
        root.addEventListener('resize', function () {
          if (resizeTimer) root.clearTimeout(resizeTimer);
          resizeTimer = root.setTimeout(function () {
            if (trail.state) centerMapOn(trail.state.node, true);
          }, 120);
        });
      }
    },

    draw: function (state) {
      if (!els.river || !state) return;

      var obs = observeState(state);
      var reachable = reachableMap(state);

      // 点击后节点会重建，先收起可能还挂在旧节点上的地点卡，避免残影
      if ((obs.isNew || obs.moved || obs.freshBattles.length) && G.PlaceCard) {
        G.PlaceCard.hide();
      }

      drawRivers();
      drawEdges(state, reachable);
      drawTrail();
      drawBattleFx(obs.freshBattles);
      drawNodes(state, obs, reachable);
      drawUnits(state);
      drawHud(state, obs);
      updateA11y(state, obs);

      if (obs.freshBattles.length) triggerBattleShake();
      if (obs.isNew || obs.moved) centerMapOn(state.node, obs.isNew);
    },

    /** 供外部高亮用（暂未使用，预留） */
    setClickHandler: function (fn) { onClickNode = fn; }
  };

  G.Render = Render;

})(typeof window !== 'undefined' ? window : globalThis);
