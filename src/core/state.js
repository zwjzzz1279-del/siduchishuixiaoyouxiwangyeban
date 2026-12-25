/* ===========================================================
   state.js —— 游戏状态：创建、日志、数值结算
   负责人：组长
   约定：状态是纯数据对象，UI 只读不改；所有修改走这里的函数
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  /* 四渡赤水的正确方向序列：西 → 东 → 西 → 东 */
  var CROSSING_PLAN = ['west', 'east', 'west', 'east'];

  var State = {

    plan: CROSSING_PLAN,

    /** 新建一局 */
    create: function () {
      var init = G.Data.initial;
      return {
        turn: 1,
        maxTurn: init.maxTurn,

        troops: init.troops,
        morale: init.morale,
        supply: init.supply,

        node: G.Data.startNode,
        prevNode: null,

        crossings: 0,          // 已完成渡河次数 0..4
        crossingLog: [],       // [{ step, dir, from, to, turn }]

        enemies: G.Data.enemies.map(function (e) {
          return {
            id: e.id,
            name: e.name,
            node: e.node,
            troops: e.troops,
            maxTroops: e.troops,
            speed: e.speed || 1,
            alive: true
          };
        }),

        firedEvents: {},       // 一次性事件是否已触发
        visited: {},           // 已筹集过补给的地点
        log: [],
        status: 'playing',     // playing | win | lose
        reason: '',
        lastEffects: null      // 供 UI 做数值跳动提示
      };
    },

    /** 追加一条日志 */
    pushLog: function (state, text, type) {
      state.log.push({
        text: text,
        type: type || 'info',
        turn: state.turn
      });
      if (state.log.length > 200) state.log.shift();
    },

    /**
     * 应用数值增减，返回实际变化量（已裁剪到合法区间）
     * effects: { troops, morale, supply }
     */
    applyEffects: function (state, effects) {
      var d = { troops: 0, morale: 0, supply: 0 };
      if (!effects) return d;

      var before;

      if (effects.troops) {
        before = state.troops;
        state.troops = Math.max(0, state.troops + effects.troops);
        d.troops = state.troops - before;
      }
      if (effects.morale) {
        before = state.morale;
        state.morale = G.Util.clamp(state.morale + effects.morale, 0, 100);
        d.morale = state.morale - before;
      }
      if (effects.supply) {
        before = state.supply;
        state.supply = G.Util.clamp(state.supply + effects.supply, 0, 200);
        d.supply = state.supply - before;
      }
      state.lastEffects = d;
      return d;
    },

    /** 下一次渡河应该是哪个方向（west / east），已完成四次返回 null */
    nextCrossingDir: function (state) {
      if (state.crossings >= CROSSING_PLAN.length) return null;
      return CROSSING_PLAN[state.crossings];
    },

    /** 是否已完成四渡 */
    crossingsDone: function (state) {
      return state.crossings >= CROSSING_PLAN.length;
    },

    /** 胜负判定；返回 'win' | 'lose' | 'playing' */
    evaluate: function (state) {
      if (state.status !== 'playing') return state.status;

      if (state.troops <= 0) {
        state.status = 'lose';
        state.reason = '红军兵力消耗殆尽，部队失去战斗力。';
        return 'lose';
      }
      if (state.supply <= 0 && state.morale <= 0) {
        state.status = 'lose';
        state.reason = '弹药粮食断绝、士气崩溃，部队无法继续行军。';
        return 'lose';
      }
      if (State.crossingsDone(state) && state.node === G.Data.goalNode) {
        state.status = 'win';
        state.reason = '红军第四次渡过赤水河后，南下乌江、佯攻贵阳、西进云南，最终从皎平渡北渡金沙江，彻底摆脱了国民党军的围追堵截。';
        return 'win';
      }
      if (state.turn > state.maxTurn) {
        state.status = 'lose';
        state.reason = '行军时间耗尽，敌军已完成合围。';
        return 'lose';
      }
      return 'playing';
    }
  };

  G.State = State;

})(typeof window !== 'undefined' ? window : globalThis);
