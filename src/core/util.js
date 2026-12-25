/* ===========================================================
   util.js —— 通用工具函数（无状态、无 DOM 依赖）
   负责人：组长
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var Util = {

    /** 限制在 [min, max] 区间 */
    clamp: function (v, min, max) {
      return v < min ? min : (v > max ? max : v);
    },

    /** 区间随机整数，含两端 */
    randInt: function (min, max) {
      return min + Math.floor(Math.random() * (max - min + 1));
    },

    /** 区间随机小数 */
    randFloat: function (min, max) {
      return min + Math.random() * (max - min);
    },

    /** 按权重随机取一项；list 每项需有 weight 字段（缺省 10）；返回 null 表示空列表 */
    weightedPick: function (list) {
      if (!list || !list.length) return null;
      var total = 0, i;
      for (i = 0; i < list.length; i++) {
        total += (typeof list[i].weight === 'number' ? list[i].weight : 10);
      }
      if (total <= 0) return null;
      var roll = Math.random() * total;
      for (i = 0; i < list.length; i++) {
        roll -= (typeof list[i].weight === 'number' ? list[i].weight : 10);
        if (roll < 0) return list[i];
      }
      return list[list.length - 1];
    },

    /** 数字千分位：30000 -> "30,000" */
    fmt: function (n) {
      n = Math.round(n);
      return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    },

    /** 生成带符号的差值文本：+1200 / -800 */
    signed: function (n) {
      n = Math.round(n);
      return (n > 0 ? '+' : '') + Util.fmt(n);
    },

    /** 深拷贝（仅用于纯数据对象） */
    clone: function (obj) {
      return JSON.parse(JSON.stringify(obj));
    },

    /** 两枚汉字数字（渡河进度用） */
    cnNum: function (n) {
      var map = ['零', '一', '二', '三', '四', '五', '六'];
      return map[n] || String(n);
    }
  };

  G.Util = Util;

})(typeof window !== 'undefined' ? window : globalThis);
