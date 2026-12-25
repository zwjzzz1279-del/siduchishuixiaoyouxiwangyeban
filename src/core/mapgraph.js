/* ===========================================================
   mapgraph.js —— 地图图结构：邻接表、边的查询、距离
   负责人：成员 B（地图组）
   地图数据在 src/data/map.data.js，这里只做查询与校验
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var byId = {};        // id -> node
  var adj = {};         // id -> [ {to, river} ]
  var edges = [];       // 规范化后的边 {a, b, river}

  function index() {
    byId = {};
    adj = {};
    edges = [];

    var nodes = (G.Data && G.Data.nodes) || [];
    var raw = (G.Data && G.Data.edges) || [];
    var i, n;

    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      byId[n.id] = n;
      adj[n.id] = [];
    }

    for (i = 0; i < raw.length; i++) {
      var e = Array.isArray(raw[i])
        ? { a: raw[i][0], b: raw[i][1], river: false }
        : { a: raw[i].a, b: raw[i].b, river: !!raw[i].river };

      if (!byId[e.a] || !byId[e.b]) {
        // 数据写错时在控制台提示，但不影响游戏启动
        if (root.console) console.warn('[mapgraph] 连线引用了不存在的节点：', e.a, e.b);
        continue;
      }
      edges.push(e);
      adj[e.a].push({ to: e.b, river: e.river });
      adj[e.b].push({ to: e.a, river: e.river });
    }
  }

  var MapGraph = {

    /** 重新读取 G.Data 并建立索引（数据改动后调用） */
    rebuild: function () { index(); return MapGraph; },

    getNode: function (id) { return byId[id] || null; },

    allNodes: function () {
      return (G.Data && G.Data.nodes) || [];
    },

    allEdges: function () { return edges; },

    /** 相邻节点 id 列表 */
    neighbors: function (id) {
      return (adj[id] || []).map(function (x) { return x.to; });
    },

    /** 两节点之间的边；不相邻返回 null */
    edge: function (a, b) {
      var list = adj[a] || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].to === b) return list[i];
      }
      return null;
    },

    /** 是否相邻 */
    connected: function (a, b) { return !!MapGraph.edge(a, b); },

    /** 该步是否跨越赤水河 */
    isRiverCrossing: function (a, b) {
      var e = MapGraph.edge(a, b);
      return !!(e && e.river);
    },

    /** 渡河方向：从 a 到 b，返回 'west' | 'east' | null（非渡河） */
    crossingDir: function (a, b) {
      var e = MapGraph.edge(a, b);
      if (!e || !e.river) return null;
      var na = byId[a], nb = byId[b];
      if (!na || !nb) return null;
      if (na.bank === nb.bank) return null;
      return na.bank === 'east' ? 'west' : 'east';
    },

    /** 节点当前驻守的敌军（数组） */
    enemiesAt: function (nodeId, state) {
      if (!state) return [];
      return state.enemies.filter(function (e) {
        return e.alive && e.node === nodeId;
      });
    },

    /** 节点上敌军总兵力 */
    enemyTroopsAt: function (nodeId, state) {
      return MapGraph.enemiesAt(nodeId, state).reduce(function (s, e) {
        return s + e.troops;
      }, 0);
    },

    /** 从 start 出发，沿图走到目标的步数（BFS），不可达返回 Infinity */
    distance: function (start, goal) {
      if (start === goal) return 0;
      var seen = {}, queue = [[start, 0]];
      seen[start] = true;
      while (queue.length) {
        var cur = queue.shift();
        var nb = adj[cur[0]] || [];
        for (var i = 0; i < nb.length; i++) {
          var t = nb[i].to;
          if (seen[t]) continue;
          if (t === goal) return cur[1] + 1;
          seen[t] = true;
          queue.push([t, cur[1] + 1]);
        }
      }
      return Infinity;
    },

    /** 朝目标方向走一步应去哪（贪心，用于敌军 AI） */
    stepToward: function (from, goal) {
      if (from === goal) return null;
      var nb = adj[from] || [];
      var best = null, bestD = Infinity;
      for (var i = 0; i < nb.length; i++) {
        var d = MapGraph.distance(nb[i].to, goal);
        if (d < bestD) { bestD = d; best = nb[i].to; }
      }
      return best;
    }
  };

  G.MapGraph = MapGraph;
  MapGraph.rebuild();

})(typeof window !== 'undefined' ? window : globalThis);
