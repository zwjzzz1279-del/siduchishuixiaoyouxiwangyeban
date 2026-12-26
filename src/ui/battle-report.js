/* ===========================================================
   battle-report.js —— 战报弹窗（打赢打输都弹）
   负责人：成员 C（战斗与音效）

   接口（给组长的 main.js 用）：
     Game.BattleReport.show(fight, opts)
       fight  就是 Game.Battle.resolve() 的返回值，或 state.battleLog 里的一条
       opts   {
                state:  当前状态（可选，用来显示回合数）
                extra:  本回合另外还有几次交战（可选，数字）
                onClose: 关闭后的回调（可选，比如接着弹结局弹窗）
              }
     Game.BattleReport.hide()

   设计说明：
     · 自带 DOM 与样式（样式在 styles/battle-report.css），不碰 E 的 game.css
     · 纯展示，不改 state；不改地图，地图在后面照常刷新
     · 战报用纸面 + 印章的样子，和整体旧地图风格一致
   =========================================================== */

(function (root) {
  'use strict';

  var G = root.Game = root.Game || {};

  var overlay = null;
  var card = null;
  var onCloseCb = null;

  /* 战况 → 标题 / 印章 / 语气 */
  var VERDICT = {
    crushing: { seal: '大捷', title: '我军大捷',     tone: 'win'  },
    win:      { seal: '捷报', title: '击溃当面之敌', tone: 'win'  },
    narrow:   { seal: '惨胜', title: '惨胜·代价不小', tone: 'warn' },
    lose:     { seal: '失利', title: '激战不利',     tone: 'lose' },
    rout:     { seal: '溃退', title: '被迫后撤',     tone: 'lose' }
  };

  function fmt(n) { return G.Util.fmt(n); }

  function ensureDom() {
    if (overlay || !root.document) return;

    overlay = root.document.createElement('div');
    overlay.className = 'br-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="br-card" role="dialog" aria-modal="true" aria-labelledby="br-title">' +
        '<div class="br-seal" id="br-seal">捷报</div>' +
        '<div class="br-head">' +
          '<h2 id="br-title">战报</h2>' +
          '<p class="br-meta" id="br-meta"></p>' +
        '</div>' +
        '<div class="br-body" id="br-body"></div>' +
        '<div class="br-foot">' +
          '<span class="br-hint">Esc 或点击空白处关闭</span>' +
          '<button class="btn btn-primary br-btn" id="br-close" type="button">继续行军</button>' +
        '</div>' +
      '</div>';

    root.document.body.appendChild(overlay);
    card = overlay.querySelector('.br-card');

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) hide();
    });
    overlay.querySelector('#br-close').addEventListener('click', hide);
    root.document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay && !overlay.hidden) hide();
    });
  }

  /** 一条战力对比条 */
  function powerBar(label, power, otherPower, side) {
    var total = Math.max(1, power + otherPower);
    var pct = Math.max(4, Math.min(100, (power / total) * 100));
    return '' +
      '<div class="br-power br-power-' + side + '">' +
        '<span class="br-power-label">' + label + '</span>' +
        '<span class="br-track"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '<span class="br-power-num">' + fmt(power) + '</span>' +
      '</div>';
  }

  function deltaLine(label, loss, tone) {
    return '' +
      '<div class="br-cell">' +
        '<span class="br-cell-label">' + label + '</span>' +
        '<span class="br-cell-num ' + (tone || '') + '">-' + fmt(loss) + '</span>' +
      '</div>';
  }

  function buildBody(fight, opts) {
    var v = VERDICT[fight.verdict] || VERDICT.win;
    var modeText = fight.mode === 'defend' ? '敌军来犯 · 我军据守' : '我军攻坚';
    var rate = fight.troopsBefore > 0 ? fight.redLoss / fight.troopsBefore : 0;
    var enemyRate = fight.enemyTroopsBefore > 0 ? fight.enemyLoss / fight.enemyTroopsBefore : 0;

    var follow = fight.win
      ? '敌军溃散，我军占领' + fight.nodeName + '，可继续行军。'
      : '部队被迫退回原驻地，本回合就此结束。';

    var html = [];

    /* 标题条：结论 + 双方 + 战力对比 */
    html.push(
      '<div class="br-verdict br-tone-' + v.tone + '">' + v.title +
        '<span class="br-verdict-sub">' + fight.odds +
        '（战力比 ' + fight.ratio.toFixed(2) + '）</span>' +
      '</div>'
    );

    html.push(
      '<div class="br-duel">' +
        '<div class="br-side">' +
          '<span class="br-side-name">中央红军</span>' +
          '<span class="br-side-troops">' + fmt(fight.troopsBefore) + ' 人</span>' +
        '</div>' +
        '<span class="br-vs">VS</span>' +
        '<div class="br-side br-side-enemy">' +
          '<span class="br-side-name">' + (fight.enemyName || '敌军') + '</span>' +
          '<span class="br-side-troops">' + fmt(fight.enemyTroopsBefore) + ' 人</span>' +
        '</div>' +
      '</div>'
    );

    html.push(
      '<div class="br-powers">' +
        powerBar('我军战力', fight.redPower, fight.enemyPower, 'red') +
        powerBar('敌军战力', fight.enemyPower, fight.redPower, 'blue') +
      '</div>'
    );

    /* 地形加成：这轮特意做成看得见的一行 */
    html.push(
      '<div class="br-terrain' + (fight.terrain && fight.terrain.factor > 1 ? ' br-terrain-on' : '') + '">' +
        '<span class="br-tag">地形</span>' +
        '<span class="br-terrain-text">' + (fight.terrain ? fight.terrain.text : '无地形加成') + '</span>' +
      '</div>'
    );

    /* 数字 */
    html.push(
      '<div class="br-grid">' +
        deltaLine('我军伤亡', fight.redLoss, 'bad') +
        deltaLine('敌军损失', fight.enemyLoss, 'good') +
        '<div class="br-cell">' +
          '<span class="br-cell-label">我军现有兵力</span>' +
          '<span class="br-cell-num">' + fmt(fight.troopsAfter) + '</span>' +
        '</div>' +
        '<div class="br-cell">' +
          '<span class="br-cell-label">伤亡占比</span>' +
          '<span class="br-cell-num ' + (rate >= 0.16 ? 'bad' : '') + '">' +
            (rate * 100).toFixed(1) + '%' +
          '</span>' +
        '</div>' +
      '</div>'
    );

    /* 一句战况 + 后续 */
    html.push('<p class="br-text">' + fight.text + '</p>');
    html.push(
      '<ul class="br-detail">' +
        '<li>' + modeText + '，' +
          (fight.terrain && fight.terrain.factor > 1
            ? (fight.terrain.side === 'red' ? '我军' : '敌军') + '得地形之利'
            : '双方均无地形加成') + '。</li>' +
        '<li>' + (fight.enemyLoss >= fight.enemyTroopsBefore
          ? '敌军被全歼（' + fmt(fight.enemyLoss) + ' 人）。'
          : '敌军伤亡占比 ' + (enemyRate * 100).toFixed(1) + '%，尚存 ' +
            fmt(fight.enemyTroopsAfter) + ' 人。') + '</li>' +
        '<li>' + follow + '</li>' +
      '</ul>'
    );

    if (opts && opts.extra) {
      html.push(
        '<p class="br-extra">本回合另有 ' + opts.extra + ' 次遭遇战，详见右侧行军日志。</p>'
      );
    }

    return { html: html.join(''), verdict: v };
  }

  function show(fight, opts) {
    if (!fight || !root.document) return;
    if (G.PlaceCard) G.PlaceCard.hide();   // 战报优先，收起地点事件卡
    opts = opts || {};
    ensureDom();
    if (!overlay) return;

    var built = buildBody(fight, opts);
    var seal = overlay.querySelector('#br-seal');
    var title = overlay.querySelector('#br-title');
    var meta = overlay.querySelector('#br-meta');
    var body = overlay.querySelector('#br-body');

    seal.textContent = built.verdict.seal;
    card.className = 'br-card br-mode-' + (fight.mode === 'defend' ? 'defend' : 'attack');
    card.setAttribute('data-tone', built.verdict.tone);

    title.textContent = '战 报';
    meta.textContent = [
      opts.state && opts.state.turn ? '第 ' + opts.state.turn + ' 回合' : '',
      fight.nodeName,
      fight.mode === 'defend' ? '遭遇战' : '攻坚战'
    ].filter(Boolean).join(' · ');

    body.innerHTML = built.html;

    overlay.hidden = false;
    onCloseCb = typeof opts.onClose === 'function' ? opts.onClose : null;

    // 音效：落章 + 胜负提示音
    if (G.Audio) {
      G.Audio.play('report');
      var sting = fight.win ? 'battleWin' : 'battleLose';
      root.setTimeout(function () { G.Audio.play(sting); }, 260);
    }

    var btn = overlay.querySelector('#br-close');
    btn.textContent = fight.win ? '继续行军' : '收拢部队';
    if (btn.focus) btn.focus();
  }

  function hide() {
    if (!overlay) return;
    overlay.hidden = true;
    var cb = onCloseCb;
    onCloseCb = null;
    if (cb) cb();
  }

  function isOpen() {
    return !!(overlay && !overlay.hidden);
  }

  G.BattleReport = {
    show: show,
    hide: hide,
    isOpen: isOpen,
    VERDICT: VERDICT
  };

})(typeof window !== 'undefined' ? window : globalThis);
