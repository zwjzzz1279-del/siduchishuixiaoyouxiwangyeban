/* ===========================================================
   mapgraph.js —— 地图图结构：邻接表、边的查询、距离与最短路
   负责人：成员 A（地图组）
   地图数据在 src/data/map.data.js，这里只做查询与校验
   接口均为只读查询：不修改 G.Data，也不修改游戏状态
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var byId = Object.create(null);   // id -> node（无原型，避免 toString 等键误命中）
  var adj = Object.create(null);    // id -> [ {to, river} ]
  var edges = [];                   // 规范化后的无向边 {a, b, river}

  function hasNode(id) {
    return id !== null && id !== undefined &&
      Object.prototype.hasOwnProperty.call(byId, id);
  }

  function warn() {
    if (root.console && typeof root.console.warn === 'function') {
      root.console.warn.apply(root.console, arguments);
    }
  }

  function copyEdge(e) {
    return { a: e.a, b: e.b, river: e.river };
  }

  function index() {
    byId = Object.create(null);
    adj = Object.create(null);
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
      var item = raw[i];
      if (!item) {
        warn('[mapgraph] 已忽略空连线：', item);
        continue;
      }
      var e = Array.isArray(item)
        ? { a: item[0], b: item[1], river: false }
        : { a: item.a, b: item.b, river: !!item.river };

      if (!hasNode(e.a) || !hasNode(e.b)) {
        // 数据写错时在控制台提示，但不影响游戏启动
        warn('[mapgraph] 连线引用了不存在的节点：', e.a, e.b);
        continue;
      }
      if (e.a === e.b) {
        warn('[mapgraph] 已忽略自环：', e.a);
        continue;
      }
      // 地图是简单无向图：反向写法或重复连线只保留第一条
      var duplicate = false;
      for (var j = 0; j < adj[e.a].length; j++) {
        if (adj[e.a][j].to === e.b) { duplicate = true; break; }
      }
      if (duplicate) {
        warn('[mapgraph] 已忽略重复连线：', e.a, e.b);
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

    getNode: function (id) { return hasNode(id) ? byId[id] : null; },

    allNodes: function () {
      return (G.Data && G.Data.nodes) || [];
    },

    /** 规范化边的副本（外部改写返回值不会污染索引） */
    allEdges: function () {
      return edges.map(copyEdge);
    },

    /** 相邻节点 id 列表 */
    neighbors: function (id) {
      return (adj[id] || []).map(function (x) { return x.to; });
    },

    /** 两节点之间的边（副本）；不相邻返回 null */
    edge: function (a, b) {
      var list = adj[a] || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].to === b) return { to: list[i].to, river: list[i].river };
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
      // 只认"东岸 <-> 西岸"的渡河连线；其他 bank（如南线）不参与四渡计数
      if (na.bank === 'east' && nb.bank === 'west') return 'west';
      if (na.bank === 'west' && nb.bank === 'east') return 'east';
      return null;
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

    /**
     * 从 start 到 goal 的最短路线（BFS，按行军步数计，边权均为 1）。
     * 返回包含起终点的 id 数组；起终点相同返回 [start]；
     * 节点不存在或不可达返回 []。等长路线取邻接表中先发现的一条。
     */
    shortestPath: function (start, goal) {
      if (!hasNode(start) || !hasNode(goal)) return [];
      if (start === goal) return [start];

      var prev = Object.create(null);   // 每个已发现节点的前驱，兼作 visited
      var queue = [start];
      var head = 0;
      prev[start] = start;

      while (head < queue.length) {
        var cur = queue[head++];
        var nb = adj[cur] || [];
        for (var i = 0; i < nb.length; i++) {
          var t = nb[i].to;
          if (prev[t] !== undefined) continue;
          prev[t] = cur;
          if (t === goal) {
            var path = [goal];
            var p = goal;
            while (p !== start) {
              p = prev[p];
              path.push(p);
            }
            return path.reverse();
          }
          queue.push(t);
        }
      }
      return [];
    },

    /** 从 start 出发能到达的全部节点 id（含自身），按 BFS 发现顺序；未知节点返回 [] */
    reachableFrom: function (start) {
      if (!hasNode(start)) return [];
      var seen = Object.create(null);
      var queue = [start];
      var head = 0;
      seen[start] = true;
      while (head < queue.length) {
        var nb = adj[queue[head++]] || [];
        for (var i = 0; i < nb.length; i++) {
          var t = nb[i].to;
          if (seen[t]) continue;
          seen[t] = true;
          queue.push(t);
        }
      }
      return queue;
    },

    /** 从 start 出发，沿图走到目标的步数（BFS），不可达返回 Infinity */
    distance: function (start, goal) {
      var path = MapGraph.shortestPath(start, goal);
      return path.length ? path.length - 1 : Infinity;
    },

    /** 沿最短路线朝目标走一步应去哪（用于敌军 AI）；无路可走返回 null */
    stepToward: function (from, goal) {
      var path = MapGraph.shortestPath(from, goal);
      return path.length > 1 ? path[1] : null;
    }
  };

  G.MapGraph = MapGraph;
  MapGraph.rebuild();

})(typeof window !== 'undefined' ? window : globalThis);
