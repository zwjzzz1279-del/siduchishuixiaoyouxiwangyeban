/* ===========================================================
   battle.js —— 战斗结算
   负责人：成员 C（战斗与音效）

   一次战斗分三段：
     1. 战力对比：兵力 × 士气系数 × 补给系数 × 地形系数 × 随机
     2. 判定胜负：战力高者胜；两边差得越近，胜方伤亡越重
     3. 结算伤亡：败方大出血并退回原地，胜方也按强度差付代价

   ★ 地形加成的修正（本轮）
     旧版把地形系数同时乘到红军和敌军身上，两边同乘等于没加成，
     文档写的"关隘 ×1.35、城市 ×1.25"实际从未生效。现在地形只加给
     "据守的一方"：
       · 我军打敌军驻地（攻坚）→ 敌军吃地形
       · 敌军追上来打我（遭遇）→ 我军吃地形
     判据：敌军所在节点 === 我军所在节点 即遭遇战，否则是攻坚。

   平衡旋钮都收在 BATTLE_CONST 里，改完跑 node tests/battle-sim.js 看数值。
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var BATTLE_CONST = {
    /* —— 士气与补给 —— */
    moraleBase: 0.72,        // 士气 0 时的战力系数
    moraleScale: 0.0052,     // 士气每点加成：士气 70 → 1.084，士气 100 → 1.24
    lowSupplyPenalty: 0.78,  // 补给为 0 时的战力折扣

    /* —— 随机波动：旧版 0.88~1.12（波动 24%），一场仗主要靠运气；
       收到 ±10%，让"打不打得赢"更看兵力和士气，玩家能提前预估 —— */
    randomMin: 0.90,
    randomMax: 1.10,

    /* —— 敌军装备系数：国民党军装备好、火力足，1 个敌兵约当 1.45 个红军战士。
       没有这个系数，开局 3 万打 1.4 万永远 100% 稳赢，战斗就成了走过场 —— */
    enemyQuality: 1.45,

    /* —— 地形防守加成：只给据守的一方 —— */
    terrainDefense: {
      pass: 1.35,            // 关隘：娄山关、乌江这类天险
      city: 1.22,            // 城市：遵义、贵阳、昆明城墙
      ford: 1.10,            // 渡口：背水而战
      town: 1.04
    },

    /* —— 伤亡 —— */
    winnerLossRate: 0.10,    // 胜方基础伤亡率
    winnerLossCap: 0.22,     // 胜方伤亡上限，防止"打赢反而亏死"
    loserLossRate: 0.26,     // 败方基础伤亡率
    loserLossMin: 0.18,
    loserLossMax: 0.40,
    loserEnemyLossRate: 0.30,// 败方也能打掉对方一部分
    minLoss: 150,            // 一场仗最少伤亡，避免出现 0

    /* —— "惨胜"门槛：伤亡占我军比例超过它，战报标惨胜 —— */
    narrowWinRate: 0.16,

    /* —— 战败的附加代价（可选接线，见 战斗与音效改动说明.md） —— */
    defeatMoraleLoss: 5
  };

  var TERRAIN_NAME = { pass: '关隘', city: '城市', ford: '渡口', town: '城镇' };

  /** 节点的地形防守加成（无加成返回 1） */
  function terrainDefense(nodeId) {
    var n = G.MapGraph.getNode(nodeId);
    if (!n) return 1;
    return BATTLE_CONST.terrainDefense[n.type] || 1;
  }

  /** 地形说明，给战报和 UI 用 */
  function terrainInfo(nodeId) {
    var n = G.MapGraph.getNode(nodeId);
    if (!n) return { label: '', factor: 1, type: '', name: '' };
    var f = terrainDefense(nodeId);
    return {
      label: n.name + '（' + (TERRAIN_NAME[n.type] || '') + '）',
      factor: f,
      type: n.type,
      name: n.name
    };
  }

  /** 战力比对应的说法，给战报做一句人话 */
  function oddsText(ratio) {
    if (ratio >= 1.8) return '我军占压倒优势';
    if (ratio >= 1.25) return '我军明显占优';
    if (ratio >= 1.05) return '我军略占上风';
    if (ratio >= 0.95) return '势均力敌';
    if (ratio >= 0.8) return '我军略处下风';
    return '敌军占明显优势';
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  var Battle = {

    CONST: BATTLE_CONST,

    /** 地形防守系数（对外暴露，UI 可用） */
    terrainDefense: terrainDefense,
    terrainInfo: terrainInfo,
    oddsText: oddsText,

    /** 红军当前战力（不含随机，用于 UI 预估与结算） */
    redPower: function (state, nodeId) {
      var moraleBonus = BATTLE_CONST.moraleBase + state.morale * BATTLE_CONST.moraleScale;
      var supplyBonus = state.supply > 0 ? 1 : BATTLE_CONST.lowSupplyPenalty;
      return state.troops * moraleBonus * supplyBonus;
    },

    /** 敌军当前战力（不含随机、不含地形） */
    enemyPower: function (state, enemy) {
      return enemy.troops * BATTLE_CONST.enemyQuality;
    },

    /**
     * 结算一次战斗
     * @param state  游戏状态（只读，唯一会写入的是 state.battleLog 战报台账）
     * @param enemy  敌军对象 { name, node, troops, ... }
     * @returns { win, redLoss, enemyLoss, redPower, enemyPower, ratio, mode,
     *            verdict, terrain, text, ... }
     */
    resolve: function (state, enemy) {
      var nodeId = enemy.node;
      var node = G.MapGraph.getNode(nodeId) || { name: '', type: 'town' };

      // 敌军就在我军脚下 → 敌军来犯、我军据守；否则是我军攻坚
      var defending = (nodeId === state.node);
      var mode = defending ? 'defend' : 'attack';

      var terrain = terrainInfo(nodeId);
      var redDefense = defending ? terrain.factor : 1;
      var foeDefense = defending ? 1 : terrain.factor;
      var terrainSide = defending ? 'red' : 'foe';

      var redBase = Battle.redPower(state, nodeId) * redDefense;
      var foeBase = Battle.enemyPower(state, enemy) * foeDefense;

      var red = redBase * G.Util.randFloat(BATTLE_CONST.randomMin, BATTLE_CONST.randomMax);
      var foe = foeBase * G.Util.randFloat(BATTLE_CONST.randomMin, BATTLE_CONST.randomMax);

      var win = red >= foe;
      // 强度比：>1 我方更强。用它决定"胜得多轻松 / 输得多难看"
      var ratio = red / Math.max(foe, 1);

      var redLoss, enemyLoss, moraleLoss = 0;

      if (win) {
        // 险胜（ratio 接近 1）伤亡重，碾压（ratio 很大）伤亡轻
        var winRate = BATTLE_CONST.winnerLossRate * (0.5 + clamp(1 / ratio, 0, 1));
        winRate = clamp(winRate, BATTLE_CONST.winnerLossRate * 0.4, BATTLE_CONST.winnerLossCap);
        redLoss = Math.max(BATTLE_CONST.minLoss, Math.round(state.troops * winRate));
        enemyLoss = enemy.troops;
      } else {
        // 败得越惨（ratio 越小）伤亡越重
        var loseRate = BATTLE_CONST.loserLossRate * (0.85 + 0.55 * (1 - clamp(ratio, 0, 1)));
        loseRate = clamp(loseRate, BATTLE_CONST.loserLossMin, BATTLE_CONST.loserLossMax);
        redLoss = Math.max(BATTLE_CONST.minLoss, Math.round(state.troops * loseRate));
        enemyLoss = Math.max(0, Math.round(enemy.troops * BATTLE_CONST.loserEnemyLossRate * clamp(ratio, 0.2, 1)));
        moraleLoss = BATTLE_CONST.defeatMoraleLoss;
      }

      redLoss = Math.min(redLoss, state.troops);
      enemyLoss = Math.min(enemyLoss, enemy.troops);

      var rate = state.troops > 0 ? redLoss / state.troops : 0;
      var verdict = !win
        ? (rate >= 0.30 ? 'rout' : 'lose')
        : (rate >= BATTLE_CONST.narrowWinRate ? 'narrow' : (rate <= 0.05 ? 'crushing' : 'win'));

      var text = win
        ? '我军在' + node.name + '击溃' + enemy.name +
          '，歼敌 ' + G.Util.fmt(enemyLoss) + ' 人，我军伤亡 ' + G.Util.fmt(redLoss) + ' 人。'
        : '我军在' + node.name + '与' + enemy.name +
          '激战不利，被迫后撤，伤亡 ' + G.Util.fmt(redLoss) + ' 人。';

      var fight = {
        win: win,
        redLoss: redLoss,
        enemyLoss: enemyLoss,
        redPower: Math.round(red),
        enemyPower: Math.round(foe),
        ratio: ratio,
        mode: mode,                    // attack 攻坚 | defend 遭遇
        verdict: verdict,              // crushing | win | narrow | lose | rout
        nodeId: nodeId,
        nodeName: node.name,
        terrain: {
          label: terrain.label,
          factor: terrain.factor,
          type: terrain.type,
          side: terrainSide,           // red 我军据守 | foe 敌军据守
          text: terrain.factor > 1
            ? terrain.label + '，' + (terrainSide === 'red' ? '我军' : '敌军') +
              '据守加成 ×' + terrain.factor.toFixed(2)
            : terrain.label + '，无地形加成'
        },
        odds: oddsText(ratio),
        redPowerRaw: Math.round(redBase),
        enemyPowerRaw: Math.round(foeBase),
        troopsBefore: state.troops,
        troopsAfter: Math.max(0, state.troops - redLoss),
        enemyTroopsBefore: enemy.troops,
        enemyTroopsAfter: Math.max(0, enemy.troops - enemyLoss),
        enemyName: enemy.name,
        moraleLoss: moraleLoss,
        text: text
      };

      // 战报台账：UI 靠它知道"这一回合打了几仗"（不改其它任何状态）
      // 说明：state.battleLog 由这里惰性创建，组长不必改 state.js
      if (!state.battleLog || !state.battleLog.push) state.battleLog = [];
      state.battleLog.push(fight);
      if (state.battleLog.length > 50) state.battleLog.shift();

      return fight;
    },

    /** 预估目标节点能不能打赢，给 UI 提示用 */
    estimate: function (state, nodeId) {
      var total = G.MapGraph.enemyTroopsAt(nodeId, state);
      if (!total) return { has: false, canWin: true, ratio: 0, troops: 0, text: '' };

      var terrain = terrainInfo(nodeId);
      var red = Battle.redPower(state, nodeId);
      var foe = total * BATTLE_CONST.enemyQuality * terrain.factor;
      var ratio = red / Math.max(foe, 1);
      var names = G.MapGraph.enemiesAt(nodeId, state).map(function (e) { return e.name; });

      return {
        has: true,
        canWin: ratio >= 1,
        ratio: ratio,
        troops: total,
        terrain: terrain,
        enemyName: names.join('、'),
        text: oddsText(ratio) + '（战力比 ' + ratio.toFixed(2) + '）' +
              (terrain.factor > 1 ? '，敌军据守' + terrain.label + ' ×' + terrain.factor.toFixed(2) : '')
      };
    }
  };

  G.Battle = Battle;

})(typeof window !== 'undefined' ? window : globalThis);
