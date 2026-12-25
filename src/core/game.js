/* ===========================================================
   game.js —— 回合循环与行动规则（游戏核心）
   负责人：组长

   一回合的构成：
     玩家行动（移动一次）→ 结算渡河/战斗/事件 → 敌军行动 → 回合 +1 → 胜负判定
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var CORE_CONST = {
    supplyPerMove: 4,      // 每次行军消耗补给
    supplyPerTurn: 1,      // 每回合自然消耗
    starveMoraleLoss: 5,   // 断粮时士气损失
    starveTroopLoss: 600,  // 断粮时兵力损失
    enemyMoveChance: 0.55  // 敌军每回合行动的概率
  };

  var Core = {

    CONST: CORE_CONST,

    state: null,

    /** 开始新一局 */
    start: function () {
      Core.state = G.State.create();
      var s = Core.state;
      var here = G.MapGraph.getNode(s.node);

      G.State.pushLog(s, '中央红军抵达' + here.name + '，全军 ' + G.Util.fmt(s.troops) + ' 人。', 'info');
      G.State.pushLog(s, '任务：完成四渡赤水，再从皎平渡北渡金沙江。', 'info');
      return s;
    },

    /** 当前可移动到的相邻节点 id 列表 */
    reachable: function () {
      var s = Core.state;
      if (!s || s.status !== 'playing') return [];
      return G.MapGraph.neighbors(s.node);
    },

    canMoveTo: function (nodeId) {
      var s = Core.state;
      if (!s || s.status !== 'playing') return false;
      return G.MapGraph.connected(s.node, nodeId);
    },

    /**
     * 移动到相邻节点
     * @returns { ok, reason, battle, crossing, event }
     */
    moveTo: function (nodeId) {
      var s = Core.state;
      if (!s || s.status !== 'playing') return { ok: false, reason: '游戏已结束' };
      if (!Core.canMoveTo(nodeId)) return { ok: false, reason: '该地点不与当前驻地相邻' };

      var result = { ok: true, battle: null, crossing: null, event: null };
      var from = s.node;
      var node = G.MapGraph.getNode(nodeId);
      var fromNode = G.MapGraph.getNode(from);

      /* ---- 1. 目标有敌军：先打 ---- */
      var foes = G.MapGraph.enemiesAt(nodeId, s);
      if (foes.length) {
        var enemy = foes[0];
        var fight = G.Battle.resolve(s, enemy);

        s.troops = Math.max(0, s.troops - fight.redLoss);
        enemy.troops = Math.max(0, enemy.troops - fight.enemyLoss);
        if (enemy.troops <= 0) enemy.alive = false;

        G.State.pushLog(s, fight.text, fight.win ? 'good' : 'bad');
        result.battle = fight;

        if (!fight.win) {
          // 战败：退回原地，本回合结束
          Core.endTurn();
          return result;
        }
      }

      /* ---- 2. 判断是否渡河 ---- */
      var dir = G.MapGraph.crossingDir(from, nodeId);
      if (dir) {
        var expected = G.State.nextCrossingDir(s);
        if (expected && dir === expected) {
          s.crossings += 1;
          s.crossingLog.push({
            step: s.crossings,
            dir: dir,
            from: from,
            to: nodeId,
            turn: s.turn
          });
          var label = '第' + G.Util.cnNum(s.crossings) + '渡赤水';
          G.State.pushLog(
            s,
            '【' + label + '】红军由' + fromNode.name + '渡过赤水河，抵达' + node.name + '。',
            'good'
          );
          result.crossing = { step: s.crossings, dir: dir };
        } else if (expected && s.crossings < 4) {
          G.State.pushLog(
            s,
            '红军由' + fromNode.name + '渡过赤水河进入' + node.name +
            '，但方向与此前态势不合，未计入四渡（下一步应' +
            (expected === 'west' ? '西渡' : '东渡') + '）。',
            'bad'
          );
        } else {
          G.State.pushLog(s, '红军由' + fromNode.name + '渡过赤水河，抵达' + node.name + '。', 'info');
        }
      }

      /* ---- 3. 移动并结算消耗 ---- */
      s.prevNode = from;
      s.node = nodeId;

      var moveCost = CORE_CONST.supplyPerMove;
      if (node.type === 'ford') moveCost += 1;   // 渡口行军更耗物资
      G.State.applyEffects(s, { supply: -moveCost });

      // 首次抵达可补充给养（同一地点不重复补给，防止刷补给）
      if (!s.visited[nodeId] && node.supply) {
        s.visited[nodeId] = true;
        G.State.applyEffects(s, { supply: node.supply });
        G.State.pushLog(
          s,
          '部队在' + node.name + '筹集到补给 +' + node.supply + '。',
          'good'
        );
      }

      /* ---- 4. 到达事件 / 渡河事件 ---- */
      var ev;
      if (dir) {
        ev = G.Events.pick(s, nodeId, 'crossing');
        result.event = G.Events.apply(s, ev);
        if (!ev) {
          var arriveEv = G.Events.pick(s, nodeId, 'arrive');
          result.event = G.Events.apply(s, arriveEv);
        }
      } else {
        ev = G.Events.pick(s, nodeId, 'arrive');
        result.event = G.Events.apply(s, ev);
      }

      /* ---- 5. 到达终点提示 ---- */
      if (nodeId === G.Data.goalNode && !G.State.crossingsDone(s)) {
        G.State.pushLog(s, '已到皎平渡，但四渡赤水尚未完成，须先完成四次渡河。', 'bad');
      }

      /* ---- 6. 回合推进 ---- */
      Core.endTurn();
      return result;
    },

    /** 回合结束：敌军行动、补给消耗、回合数增加、胜负判定 */
    endTurn: function () {
      var s = Core.state;
      if (!s || s.status !== 'playing') return s;

      Core.enemyTurn(s);

      // 自然消耗
      G.State.applyEffects(s, { supply: -CORE_CONST.supplyPerTurn });

      // 断粮惩罚
      if (s.supply <= 0) {
        G.State.applyEffects(s, {
          morale: -CORE_CONST.starveMoraleLoss,
          troops: -CORE_CONST.starveTroopLoss
        });
        G.State.pushLog(s, '部队断粮，战士靠野菜充饥，出现非战斗减员。', 'bad');
      }

      s.turn += 1;

      if (s.turn <= s.maxTurn) {
        G.State.pushLog(s, '第 ' + s.turn + ' 回合开始', 'turn');
      }

      G.State.evaluate(s);
      return s;
    },

    /** 敌军行动：向红军靠拢，接触即交战 */
    enemyTurn: function (s) {
      var i, e;
      for (i = 0; i < s.enemies.length; i++) {
        e = s.enemies[i];
        if (!e.alive) continue;

        var steps = e.speed || 1;
        for (var k = 0; k < steps; k++) {
          if (!e.alive) break;

          var next = G.MapGraph.stepToward(e.node, s.node);
          if (!next || next === e.node) break;

          // 不与其他敌军叠在同一节点
          var occupied = s.enemies.some(function (o) {
            return o !== e && o.alive && o.node === next;
          });
          if (occupied) break;

          var fromName = (G.MapGraph.getNode(e.node) || {}).name;
          e.node = next;
          var toName = (G.MapGraph.getNode(next) || {}).name;

          // 撞上红军 → 交战
          if (next === s.node) {
            var fight = G.Battle.resolve(s, e);
            s.troops = Math.max(0, s.troops - fight.redLoss);
            e.troops = Math.max(0, e.troops - fight.enemyLoss);
            if (e.troops <= 0) e.alive = false;

            G.State.pushLog(
              s,
              e.name + '由' + fromName + '追至' + toName + '，与我军遭遇。' + fight.text,
              fight.win ? 'good' : 'bad'
            );

            if (s.troops <= 0) {
              G.State.evaluate(s);
              return;
            }
            break;   // 交战一次即止，不再继续机动
          }
        }
      }
    },

    /** 进度摘要，供 UI 使用 */
    summary: function () {
      var s = Core.state;
      if (!s) return null;
      return {
        turn: s.turn,
        maxTurn: s.maxTurn,
        troops: s.troops,
        morale: s.morale,
        supply: s.supply,
        crossings: s.crossings,
        nextDir: G.State.nextCrossingDir(s),
        atGoal: s.node === G.Data.goalNode,
        status: s.status,
        reason: s.reason
      };
    }
  };

  G.Core = Core;

})(typeof window !== 'undefined' ? window : globalThis);
