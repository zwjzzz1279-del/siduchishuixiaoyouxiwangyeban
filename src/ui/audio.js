/* ===========================================================
   audio.js —— 音效（WebAudio 实时合成，不依赖任何音频文件）
   负责人：成员 F（音频与体验组）

   设计理由：作业要求"双击 index.html 就能玩"，外链音频在 file:// 下
   可能被浏览器拦截，因此全部用振荡器实时合成。
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var ctx = null;
  var enabled = true;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  /**
   * 播放一个音符
   * @param freq 频率 Hz
   * @param dur  时长 s
   * @param type 波形
   * @param gain 音量 0..1
   * @param delay 延迟 s
   */
  function tone(freq, dur, type, gain, delay) {
    var c = ensureCtx();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);

    var osc = c.createOscillator();
    var g = c.createGain();

    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var SFX = {
    /** 行军 */
    move: function () {
      tone(420, 0.07, 'triangle', 0.05);
      tone(320, 0.09, 'triangle', 0.04, 0.06);
    },

    /** 渡河 */
    cross: function () {
      tone(392, 0.10, 'sine', 0.06);
      tone(523, 0.12, 'sine', 0.06, 0.09);
      tone(659, 0.16, 'sine', 0.05, 0.19);
    },

    /** 战斗 */
    battle: function () {
      tone(180, 0.16, 'sawtooth', 0.07);
      tone(140, 0.20, 'sawtooth', 0.06, 0.10);
    },

    /** 失败 */
    lose: function () {
      tone(330, 0.22, 'sine', 0.07);
      tone(262, 0.26, 'sine', 0.06, 0.18);
      tone(196, 0.42, 'sine', 0.06, 0.38);
    },

    /** 胜利 */
    win: function () {
      tone(523, 0.14, 'sine', 0.07);
      tone(659, 0.14, 'sine', 0.07, 0.13);
      tone(784, 0.16, 'sine', 0.07, 0.26);
      tone(1047, 0.40, 'sine', 0.06, 0.40);
    }
  };

  G.Audio = {
    play: function (name) {
      if (!enabled) return;
      var fn = SFX[name];
      if (fn) {
        try { fn(); } catch (e) { /* 静默失败，不影响游戏 */ }
      }
    },

    setEnabled: function (v) { enabled = !!v; },

    isEnabled: function () { return enabled; }
  };

})(typeof window !== 'undefined' ? window : globalThis);
