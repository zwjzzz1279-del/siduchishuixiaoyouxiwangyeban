/* ===========================================================
   events.js —— 事件触发与结算
   负责人：成员 C（剧情与事件组）
   事件数据在 src/data/events.data.js

   支持字段：
     at / when / weight（weight=0 仅由连续触发链兑现）/ once
     condition：minTurn / maxTurn / minCrossings /
                supplyAtMost / supplyAtLeast / moraleBelow / nodeIn
     chain：{ id: 后续事件 id, afterTurns: 间隔回合数 }
     reveal：标记已揭示敌军部署（供后续迷雾功能使用，不参与结算）
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var Events = {

    /** 距离 / 渡河后触发事件的基准概率 */
    ARRIVE_CHANCE: 0.62,
    CROSSING_CHANCE: 1.0,

    /** 兼容旧存档：按需补齐事件链与情报字段 */
    ensureState: function (state) {
      if (!state.pendingEvents) state.pendingEvents = [];
      return state;
    },

    /**
     * 检查事件触发条件
     * @param state  游戏状态
     * @param nodeId 当前所在（或即将进入）的节点
     */
    checkCondition: function (event, state, nodeId) {
      var c = event.condition;
      if (!c) return true;
      if (c.minTurn != null && state.turn < c.minTurn) return false;
      if (c.maxTurn != null && state.turn > c.maxTurn) return false;
      if (c.minCrossings != null && state.crossings < c.minCrossings) return false;
      if (c.supplyAtMost != null && state.supply > c.supplyAtMost) return false;
      if (c.supplyAtLeast != null && state.supply < c.supplyAtLeast) return false;
      if (c.moraleBelow != null && state.morale >= c.moraleBelow) return false;
      if (c.nodeIn && nodeId && c.nodeIn.indexOf(nodeId) === -1) return false;
      return true;
    },

    /**
     * 取出一条到期且满足条件的连续触发事件
     * 到期但条件已不成立的排队项直接作废（如断粮期间已筹到粮）
     */
    takeDueChain: function (state, nodeId, phase) {
      Events.ensureState(state);
      var byId = {};
      var all = G.Data.events || [];
      for (var i = 0; i < all.length; i++) byId[all[i].id] = all[i];

      var due = null;
      var keep = [];
      var pending = state.pendingEvents;

      for (var j = 0; j < pending.length; j++) {
        var item = pending[j];
        var ev = byId[item.id];
        if (!ev || state.firedEvents[ev.id]) continue;

        if (item.dueTurn > state.turn ||
            (ev.when || 'arrive') !== phase) {
          keep.push(item);
          continue;
        }

        if (!Events.checkCondition(ev, state, nodeId)) continue;

        if (!due) {
          due = ev;             // 本回合只兑现一条链事件，其余顺延
        } else {
          keep.push(item);
        }
      }

      state.pendingEvents = keep;
      return due;
    },

    /**
     * 抽取一个事件
     * @param state  游戏状态
     * @param nodeId 当前所在（或即将进入）的节点
     * @param phase  'arrive' | 'crossing'
     * @returns 事件对象或 null
     */
    pick: function (state, nodeId, phase) {
      phase = phase || 'arrive';
      Events.ensureState(state);

      var pool = (G.Data.events || []).filter(function (e) {
        var when = e.when || 'arrive';
        if (when !== phase) return false;
        if (e.once && state.firedEvents[e.id]) return false;
        if (e.weight === 0) return false;   // 仅由连续触发链兑现，不进随机池
        if (e.at) {
          // 历史事件：只在指定地点、只在到达时
          if (phase !== 'arrive' || e.at !== nodeId) return false;
        }
        return Events.checkCondition(e, state, nodeId);
      });

      // 1. 指定地点的历史事件优先，且必定触发（独占本回合事件位）
      var fixed = pool.filter(function (e) { return !!e.at; });
      if (fixed.length) return fixed[0];

      // 2. 连续触发链到期兑现
      var chained = Events.takeDueChain(state, nodeId, phase);
      if (chained) return chained;

      // 3. 随机事件按概率
      var chance = phase === 'crossing' ? Events.CROSSING_CHANCE : Events.ARRIVE_CHANCE;
      if (Math.random() > chance) return null;

      return G.Util.weightedPick(pool);
    },

    /**
     * 结算事件：应用数值、写日志、标记一次性事件、登记连续触发链
     * @returns { event, delta }
     */
    apply: function (state, event) {
      if (!event) return null;
      Events.ensureState(state);

      if (event.once || event.at) {
        state.firedEvents[event.id] = true;
      }

      // 登记后续事件，间隔 afterTurns 回合后按条件兑现
      if (event.chain && event.chain.id) {
        state.pendingEvents.push({
          id: event.chain.id,
          dueTurn: state.turn + (event.chain.afterTurns != null ? event.chain.afterTurns : 1)
        });
      }

      // 情报揭示：仅记录状态，不影响当前数值结算
      if (event.reveal) {
        state.revealed = true;
        state.revealedTurn = state.turn;
      }

      var delta = G.State.applyEffects(state, event.effects);

      var bits = [];
      if (delta.troops) bits.push('兵力 ' + G.Util.signed(delta.troops));
      if (delta.morale) bits.push('士气 ' + G.Util.signed(delta.morale));
      if (delta.supply) bits.push('补给 ' + G.Util.signed(delta.supply));

      var text = '【' + event.title + '】' + event.text +
                 (bits.length ? '（' + bits.join('，') + '）' : '');

      G.State.pushLog(state, text, event.log || 'info');

      return { event: event, delta: delta };
    }
  };

  G.Events = Events;

})(typeof window !== 'undefined' ? window : globalThis);
