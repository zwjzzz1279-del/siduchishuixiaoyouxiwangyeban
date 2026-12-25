/* ===========================================================
   events.js —— 事件触发与结算
   负责人：成员 C（剧情与事件组）
   事件数据在 src/data/events.data.js
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var Events = {

    /** 距离 / 渡河后触发事件的基准概率 */
    ARRIVE_CHANCE: 0.62,
    CROSSING_CHANCE: 1.0,

    /**
     * 抽取一个事件
     * @param state  游戏状态
     * @param nodeId 当前所在（或即将进入的）节点
     * @param phase  'arrive' | 'crossing'
     * @returns 事件对象或 null
     */
    pick: function (state, nodeId, phase) {
      phase = phase || 'arrive';

      var pool = (G.Data.events || []).filter(function (e) {
        var when = e.when || 'arrive';
        if (when !== phase) return false;
        if (e.once && state.firedEvents[e.id]) return false;
        if (e.at) {
          // 历史事件：只在指定地点、只在到达时
          if (phase !== 'arrive' || e.at !== nodeId) return false;
        }
        return true;
      });

      // 1. 指定地点的历史事件优先，且必定触发
      var fixed = pool.filter(function (e) { return !!e.at; });
      if (fixed.length) return fixed[0];

      // 2. 随机事件按概率
      var chance = phase === 'crossing' ? Events.CROSSING_CHANCE : Events.ARRIVE_CHANCE;
      if (Math.random() > chance) return null;

      return G.Util.weightedPick(pool);
    },

    /**
     * 结算事件：应用数值、写日志、标记一次性事件
     * @returns { event, delta }
     */
    apply: function (state, event) {
      if (!event) return null;

      if (event.once || event.at) {
        state.firedEvents[event.id] = true;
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
