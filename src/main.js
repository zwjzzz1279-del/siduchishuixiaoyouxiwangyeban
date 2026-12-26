/* ===========================================================
   main.js —— 启动与交互接线
   负责人：组长
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};
  var $ = function (id) { return document.getElementById(id); };

  var modalEl = null;
  var modalTitle = null;
  var modalBody = null;

  var HELP_HTML = [
    '<p><b>目标</b>：带着中央红军走完<b>四渡赤水</b>，再从皎平渡北渡金沙江。</p>',
    '<ul>',
    '<li>点击地图上<b>带绿圈</b>的地点行军，每次移动消耗 1 回合、消耗补给。</li>',
    '<li>标 <b>金色圆点</b> 的是渡口。<b>渡过赤水河</b>才算一次"渡"。</li>',
    '<li>四渡方向必须是 <b>西 → 东 → 西 → 东</b>。方向不对会照常过河，但<b>不计入</b>四渡。</li>',
    '<li>蓝色标记是国民党军。走进敌军驻地会<b>开战</b>；打赢才能占据，打输退回原地。</li>',
    '<li>士气影响战力，补给归零会不断减员。</li>',
    '</ul>',
    '<p><b>胜利</b>：完成四渡 + 抵达皎平渡。<b>失败</b>：兵力耗尽、或 30 回合内没完成。</p>',
    '<p style="color:#8a5a2b">提示：鼠标停在地点上可看历史背景。</p>'
  ].join('');

  /* ---------------- 弹层 ---------------- */

  function showModal(title, html, buttonText) {
    if (!modalEl) return;
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    $('modal-close').textContent = buttonText || '知道了';
    modalEl.hidden = false;
    $('modal-close').focus();
  }

  function hideModal() {
    if (modalEl) modalEl.hidden = true;
  }

  /* ---------------- 行动 ---------------- */

  function refresh() {
    G.Render.draw(G.Core.state);
  }

  function handleNodeClick(nodeId) {
    var state = G.Core.state;
    if (!state || state.status !== 'playing') return;

    var target = G.MapGraph.getNode(nodeId);
    if (!target) return;

    var before = {
      crossings: state.crossings,
      status: state.status,
      node: state.node,
      battles: (state.battleLog || []).length
    };
    var res = G.Core.moveTo(nodeId);

    if (!res.ok) return;

    // 音效（成员 C）：先看有没有打起来，再看是不是渡河，最后才是普通行军
    if (res.battle) {
      G.Audio.play('battle');
    } else if (state.node !== before.node && G.MapGraph.crossingDir(state.prevNode, state.node)) {
      // 这一步过了河：方向对＝渡河成功，方向不对＝低沉的"渡河失败"
      G.Audio.play(res.crossing ? 'cross' : 'crossFail');
    } else if (res.crossing) {
      G.Audio.play('cross');
    } else {
      G.Audio.play('move');
    }

    refresh();

    // 战报弹窗（成员 C）：本回合可能有一场攻坚 + 若干场遭遇战
    var fresh = (state.battleLog || []).slice(before.battles);
    var ended = state.status !== before.status && state.status !== 'playing';

    if (fresh.length) {
      G.BattleReport.show(fresh[0], {
        state: state,
        extra: Math.max(0, fresh.length - 1),
        onClose: ended ? function () { showResult(state); } : null
      });
    } else if (ended) {
      showResult(state);
    }
  }

function showResult(state) {
  if (G.PlaceCard) G.PlaceCard.hide();
    var win = state.status === 'win';
    var title = win ? '胜利：四渡赤水' : '行军失败';

    G.Audio.play(win ? 'win' : 'lose');

    var html = [
      '<p>' + state.reason + '</p>',
      '<p style="margin-top:16px">',
      '用时：第 ' + state.turn + ' 回合　',
      '剩余兵力：' + G.Util.fmt(state.troops) + ' 人　',
      '士气：' + state.morale + '　补给：' + state.supply,
      '</p>',
      '<p>四渡完成：' + state.crossings + ' / 4</p>'
    ].join('');

    showModal(title, html, win ? '再来一局' : '重新开始');

    $('modal-close').onclick = function () {
      hideModal();
      $('modal-close').onclick = hideModal;
      restart();
    };
  }

  function restart() {
    G.Core.start();
    refresh();
  }

  /* ---------------- 启动 ---------------- */

  function boot() {
    modalEl = $('overlay');
    modalTitle = $('modal-title');
    modalBody = $('modal-body');

    G.Render.init({ onClickNode: handleNodeClick });
    G.Core.start();
    refresh();

    $('btn-help').addEventListener('click', function () {
      showModal('玩法说明', HELP_HTML);
    });

    $('btn-restart').addEventListener('click', function () {
      showModal('重新开始', '<p>确定要放弃当前进度，重新开始一局吗？</p>', '重新开始');
      $('modal-close').onclick = function () {
        hideModal();
        $('modal-close').onclick = hideModal;
        restart();
      };
    });

    $('modal-close').addEventListener('click', hideModal);

    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) hideModal();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideModal();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})(typeof window !== 'undefined' ? window : globalThis);
