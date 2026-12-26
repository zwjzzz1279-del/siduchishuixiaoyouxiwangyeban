/* ===========================================================
   place-card.js —— 地点事件卡（鼠标悬停时在屏幕中央弹出）
   负责人：界面组

   用法：Game.PlaceCard.show(node, state) / Game.PlaceCard.hide()
   · 纯展示，不改任何状态；pointer-events: none，不挡点击
   · 内容：地名、类型、补给、该地点的 1935 年史实（数据里的 note 字段）
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var TYPE_NAME = { city: '城市', town: '城镇', ford: '渡口', pass: '关隘' };
  var TYPE_TAG = { city: '城', town: '镇', ford: '渡', pass: '关' };

  var overlay = null;
  var els = {};
  var hideTimer = null;

  function ensureDom() {
    if (overlay || !root.document) return;
    var doc = root.document;

    overlay = doc.createElement('div');
    overlay.className = 'pc-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="pc-card">' +
        '<div class="pc-top">' +
          '<span class="pc-type" id="pc-type"></span>' +
          '<span class="pc-supply" id="pc-supply"></span>' +
        '</div>' +
        '<h3 class="pc-name" id="pc-name"></h3>' +
        '<div class="pc-note" id="pc-note"></div>' +
        '<div class="pc-foot"><span class="pc-seal">' + '史实' + '</span>' +
          '<span class="pc-hint">点击该地可向其行军</span></div>' +
      '</div>';

    doc.body.appendChild(overlay);
    els.type = overlay.querySelector('#pc-type');
    els.supply = overlay.querySelector('#pc-supply');
    els.name = overlay.querySelector('#pc-name');
    els.note = overlay.querySelector('#pc-note');
  }

  function show(node) {
    if (!root.document || !node) return;
    // 战报弹窗 / 结局弹窗 / 玩法说明打开时，事件卡让位，避免两个卡片叠在一起
    if (blocked()) { hide(); return; }
    ensureDom();
    if (!overlay) return;

    els.type.textContent = (TYPE_TAG[node.type] || '地') + ' · ' +
      (TYPE_NAME[node.type] || '地点') + (node.bank === 'west' ? '（河西）' : '');
    els.supply.textContent = '补给 +' + (node.supply || 0);
    els.name.textContent = node.name;
    els.note.textContent = node.note || '（暂无史料说明）';

    overlay.classList.add('pc-on');
    overlay.setAttribute('aria-hidden', 'false');

    if (hideTimer) { root.clearTimeout(hideTimer); hideTimer = null; }
  }

  function hide() {
    if (!overlay) return;
    overlay.classList.remove('pc-on');
    overlay.setAttribute('aria-hidden', 'true');
  }

  /** 是否有更高优先级的弹层正在显示 */
  function blocked() {
    var doc = root.document;
    if (!doc) return false;
    if (G.BattleReport && typeof G.BattleReport.isOpen === 'function' && G.BattleReport.isOpen()) {
      return true;
    }
    var br = doc.querySelector('.br-overlay');
    if (br && !br.hidden) return true;
    var modal = doc.getElementById('overlay');
    if (modal && !modal.hidden) return true;
    return false;
  }

  /** 触屏：短暂显示后用定时器收起 */
  function flash(node, ms) {
    show(node);
    if (hideTimer) root.clearTimeout(hideTimer);
    hideTimer = root.setTimeout(hide, ms || 2600);
  }

  G.PlaceCard = { show: show, hide: hide, flash: flash, blocked: blocked };

})(typeof window !== 'undefined' ? window : globalThis);
