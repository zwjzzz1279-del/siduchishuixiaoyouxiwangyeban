/* ===========================================================
   battle.js —— 战斗结算
   负责人：成员 D（战斗组）

   规则（可在 BATTLE_CONST 里调平衡）：
     红军战力 = 兵力 × 士气系数 × 补给系数 × 地形系数 × 随机
     敌军战力 = 兵力 × 地形系数 × 随机
     战力高者获胜；胜方也按强度差承受损失
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var BATTLE_CONST = {
    moraleBase: 0.70,      // 士气系数基数
    moraleScale: 0.005,    // 士气每点带来的加成
    lowSupplyPenalty: 0.75,// 补给为 0 时的战力折扣
    randomMin: 0.88,
    randomMax: 1.12,
    passDefense: 1.35,     // 关隘/城市防守加成
    cityDefense: 1.25,
    winnerLossRate: 0.12,  // 胜方按对方强度比例损失
    loserLossRate: 0.32,   // 败方损失比例
    minLoss: 120
  };

  /** 地形防守系数 */
  function terrainFactor(nodeId) {
    var n = G.MapGraph.getNode(nodeId);
    if (!n) return 1;
    if (n.type === 'pass') return BATTLE_CONST.passDefense;
    if (n.type === 'city') return BATTLE_CONST.cityDefense;
    return 1;
  }

  var Battle = {

    CONST: BATTLE_CONST,

    /** 红军当前战力（用于 UI 预估与结算） */
    redPower: function (state, nodeId) {
      var moraleBonus = BATTLE_CONST.moraleBase + state.morale * BATTLE_CONST.moraleScale;
      var supplyBonus = state.supply > 0 ? 1 : BATTLE_CONST.lowSupplyPenalty;
      return state.troops * moraleBonus * supplyBonus * terrainFactor(nodeId);
    },

    /** 敌军战力 */
    enemyPower: function (state, enemy) {
      return enemy.troops * terrainFactor(enemy.node);
    },

    /**
     * 结算一次战斗
     * @returns { win, redLoss, enemyLoss, redPower, enemyPower, text }
     */
    resolve: function (state, enemy) {
      var red = Battle.redPower(state, enemy.node) *
                G.Util.randFloat(BATTLE_CONST.randomMin, BATTLE_CONST.randomMax);
      var foe = Battle.enemyPower(state, enemy) *
                G.Util.randFloat(BATTLE_CONST.randomMin, BATTLE_CONST.randomMax);

      var win = red >= foe;
      var ratio = foe / Math.max(red, 1);

      var redLoss, enemyLoss;

      if (win) {
        redLoss = Math.max(
          BATTLE_CONST.minLoss,
          Math.round(state.troops * BATTLE_CONST.winnerLossRate * ratio)
        );
        enemyLoss = enemy.troops;
      } else {
        redLoss = Math.max(
          BATTLE_CONST.minLoss,
          Math.round(state.troops * BATTLE_CONST.loserLossRate)
        );
        enemyLoss = Math.max(0, Math.round(enemy.troops * 0.25));
      }

      redLoss = Math.min(redLoss, state.troops);
      enemyLoss = Math.min(enemyLoss, enemy.troops);

      var text = win
        ? '我军在' + (G.MapGraph.getNode(enemy.node) || {}).name + '击溃' + enemy.name +
          '，歼敌 ' + G.Util.fmt(enemyLoss) + ' 人，我军伤亡 ' + G.Util.fmt(redLoss) + ' 人。'
        : '我军在' + (G.MapGraph.getNode(enemy.node) || {}).name + '与' + enemy.name +
          '激战不利，被迫后撤，伤亡 ' + G.Util.fmt(redLoss) + ' 人。';

      return {
        win: win,
        redLoss: redLoss,
        enemyLoss: enemyLoss,
        redPower: Math.round(red),
        enemyPower: Math.round(foe),
        text: text
      };
    },

    /** 预估能否打赢（给 UI 显示"敌军 XXX 人"用的提示） */
    estimate: function (state, nodeId) {
      var total = G.MapGraph.enemyTroopsAt(nodeId, state);
      if (!total) return { has: false, canWin: true, ratio: 0, troops: 0 };
      var red = Battle.redPower(state, nodeId);
      var foe = total * terrainFactor(nodeId);
      return {
        has: true,
        canWin: red >= foe,
        ratio: red / Math.max(foe, 1),
        troops: total
      };
    }
  };

  G.Battle = Battle;

})(typeof window !== 'undefined' ? window : globalThis);
