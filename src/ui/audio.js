/* ===========================================================
   audio.js —— 音效（WebAudio 实时合成，不依赖任何音频文件）
   负责人：成员 C（战斗与音效）

   为什么不用音频文件：作业要求"双击 index.html 就能玩"，file:// 下外链
   音频容易被浏览器拦，全部用振荡器 + 噪声实时合成最稳。

   本轮的改动：
     1. 加了主音量与开关（G.Audio.setEnabled / toggle / setVolume）
     2. 第一次点击/按键时自动解锁 AudioContext（手机浏览器必须）
     3. 增加了渡河成功/失败两套音效，方向不对是低沉的"闷响 + 下行"
     4. 战斗音效换成鼓点 + 枪声（噪声脉冲），战报弹出另有落章声
     5. 所有音效都做了音量归一，不会某一个特别吵

   用法：G.Audio.play('cross')、G.Audio.play('battle')
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var enabled = true;
  var volume = 0.55;
  var unlockHooked = false;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  /** 第一次用户交互时解锁音频，手机浏览器要求必须在手势里创建 */
  function installUnlock() {
    if (unlockHooked || !root.document) return;
    unlockHooked = true;
    var kick = function () {
      var c = ensureCtx();
      if (c && c.state === 'suspended' && c.resume) {
        try { c.resume(); } catch (e) { /* 忽略 */ }
      }
      root.document.removeEventListener('pointerdown', kick, true);
      root.document.removeEventListener('keydown', kick, true);
      root.document.removeEventListener('touchstart', kick, true);
    };
    root.document.addEventListener('pointerdown', kick, true);
    root.document.addEventListener('keydown', kick, true);
    root.document.addEventListener('touchstart', kick, true);
  }

  /** 1 秒白噪声，复用缓冲，避免每次新建 */
  function noiseBuffer(c) {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(c.sampleRate * 1.0);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  /**
   * 一个音符
   * @param o { freq, to, dur, type, gain, delay, attack }
   *        freq 起始频率、to 结束频率（滑音）、dur 时长、type 波形、gain 音量
   */
  function tone(o) {
    var c = ensureCtx();
    if (!c) return;
    var t0 = c.currentTime + (o.delay || 0);
    var dur = o.dur || 0.12;
    var peak = o.gain == null ? 0.12 : o.gain;
    var atk = o.attack || 0.012;

    var osc = c.createOscillator();
    var g = c.createGain();

    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to && o.to !== o.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    }

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /**
   * 一段噪声（水声、枪声、风声都靠它）
   * @param o { dur, gain, delay, filter, q, type }
   */
  function noise(o) {
    var c = ensureCtx();
    if (!c) return;
    var t0 = c.currentTime + (o.delay || 0);
    var dur = o.dur || 0.2;

    var src = c.createBufferSource();
    src.buffer = noiseBuffer(c);

    var filter = c.createBiquadFilter();
    filter.type = o.type || 'bandpass';
    filter.frequency.setValueAtTime(o.filter || 1200, t0);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + dur);
    filter.Q.value = o.q == null ? 0.8 : o.q;

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain == null ? 0.1 : o.gain), t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** 战鼓：低频短促 + 一点噪声的鼓皮声 */
  function drum(freq, gain, delay) {
    tone({ freq: freq || 96, to: (freq || 96) * 0.55, dur: 0.20, type: 'sine', gain: gain || 0.16, delay: delay || 0, attack: 0.006 });
    noise({ dur: 0.09, gain: (gain || 0.16) * 0.5, delay: (delay || 0) + 0.005, filter: 900, q: 0.6 });
  }

  /** 步枪：极短的高频噪声脉冲 */
  function shot(delay, gain) {
    noise({ dur: 0.055, gain: gain || 0.07, delay: delay || 0, filter: 2600, to: 700, q: 0.5 });
  }

  var SFX = {

    /** 行军：两声短促的脚步 */
    move: function () {
      tone({ freq: 260, to: 200, dur: 0.06, type: 'triangle', gain: 0.075 });
      tone({ freq: 210, to: 165, dur: 0.08, type: 'triangle', gain: 0.065, delay: 0.07 });
      noise({ dur: 0.10, gain: 0.03, delay: 0.01, filter: 700, q: 0.5 });
    },

    /** 渡河成功：水声一荡 + 上行的三音（一渡、二渡……越渡越亮） */
    cross: function () {
      noise({ dur: 0.34, gain: 0.10, filter: 900, to: 1800, q: 1.2 });
      tone({ freq: 392, dur: 0.11, type: 'sine', gain: 0.10, delay: 0.02 });
      tone({ freq: 523, dur: 0.12, type: 'sine', gain: 0.10, delay: 0.13 });
      tone({ freq: 659, dur: 0.22, type: 'sine', gain: 0.09, delay: 0.25 });
    },

    /** 渡河失败（方向不对）：同样的水声，但落成一声闷响 + 下行两音 */
    crossFail: function () {
      noise({ dur: 0.30, gain: 0.09, filter: 700, to: 260, q: 0.7 });
      tone({ freq: 294, to: 262, dur: 0.16, type: 'sine', gain: 0.09, delay: 0.04 });
      tone({ freq: 220, to: 175, dur: 0.26, type: 'sine', gain: 0.09, delay: 0.18 });
      noise({ dur: 0.12, gain: 0.05, delay: 0.42, filter: 320, q: 0.4, type: 'lowpass' });
    },

    /** 开战：三通鼓 + 一排枪声 */
    battle: function () {
      drum(120, 0.20, 0);
      drum(104, 0.16, 0.11);
      drum(88, 0.18, 0.22);
      shot(0.30, 0.075);
      shot(0.36, 0.06);
      shot(0.43, 0.07);
      noise({ dur: 0.5, gain: 0.05, delay: 0.3, filter: 500, q: 0.6, type: 'lowpass' });
    },

    /** 胜利：号角上行（战术胜利，不铺垫太长） */
    battleWin: function () {
      tone({ freq: 523, dur: 0.13, type: 'triangle', gain: 0.11 });
      tone({ freq: 659, dur: 0.13, type: 'triangle', gain: 0.11, delay: 0.12 });
      tone({ freq: 784, dur: 0.30, type: 'triangle', gain: 0.10, delay: 0.24 });
    },

    /** 失利：下行两音 + 一记闷鼓 */
    battleLose: function () {
      tone({ freq: 330, to: 300, dur: 0.18, type: 'sine', gain: 0.10 });
      tone({ freq: 247, to: 196, dur: 0.40, type: 'sine', gain: 0.10, delay: 0.16 });
      drum(78, 0.12, 0.14);
    },

    /** 战报落章：纸声 + 一记盖章（战报弹窗打开时） */
    report: function () {
      noise({ dur: 0.14, gain: 0.045, filter: 3200, q: 0.5 });
      tone({ freq: 150, to: 90, dur: 0.13, type: 'sine', gain: 0.13, delay: 0.14, attack: 0.004 });
      noise({ dur: 0.10, gain: 0.05, delay: 0.14, filter: 600, q: 0.4, type: 'lowpass' });
    },

    /** 结局：全面胜利 */
    win: function () {
      tone({ freq: 523, dur: 0.14, type: 'triangle', gain: 0.11 });
      tone({ freq: 659, dur: 0.14, type: 'triangle', gain: 0.11, delay: 0.13 });
      tone({ freq: 784, dur: 0.16, type: 'triangle', gain: 0.11, delay: 0.26 });
      tone({ freq: 1047, dur: 0.50, type: 'sine', gain: 0.10, delay: 0.40 });
      drum(104, 0.10, 0.40);
    },

    /** 结局：失败 */
    lose: function () {
      tone({ freq: 330, dur: 0.24, type: 'sine', gain: 0.10 });
      tone({ freq: 262, dur: 0.26, type: 'sine', gain: 0.10, delay: 0.20 });
      tone({ freq: 196, dur: 0.60, type: 'sine', gain: 0.10, delay: 0.42 });
      drum(70, 0.12, 0.42);
    }
  };

  var Audio = {

    /** 可用音效名（方便自检/调试） */
    names: Object.keys(SFX),

    /**
     * 播放音效
     * @param name 'move' | 'cross' | 'crossFail' | 'battle' | 'battleWin' |
     *             'battleLose' | 'report' | 'win' | 'lose'
     */
    play: function (name) {
      if (!enabled) return;
      var fn = SFX[name];
      if (!fn) return;
      if (!ensureCtx()) return;
      try { fn(); } catch (e) { /* 静默失败，绝不影响游戏 */ }
    },

    /** 手动解锁（一般不用，installUnlock 会自动挂） */
    unlock: function () {
      var c = ensureCtx();
      if (c && c.state === 'suspended' && c.resume) {
        try { c.resume(); } catch (e) { /* 忽略 */ }
      }
    },

    setEnabled: function (v) {
      enabled = !!v;
      if (master) master.gain.value = enabled ? volume : 0.0001;
      return enabled;
    },

    isEnabled: function () { return enabled; },

    toggle: function () { return Audio.setEnabled(!enabled); },

    /** 0..1 */
    setVolume: function (v) {
      volume = Math.max(0, Math.min(1, v));
      if (master && enabled) master.gain.value = volume;
      return volume;
    },

    getVolume: function () { return volume; }
  };

  installUnlock();

  G.Audio = Audio;

})(typeof window !== 'undefined' ? window : globalThis);
