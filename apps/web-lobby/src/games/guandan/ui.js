/**
 * 掼蛋 UI — 绿毡桌 · 重叠手牌 · 桌面结算
 * play9fin7c — Colyseus online play + level HUD + ui2c play / ui2d settle skins
 */
import { createGuanDanTable, cardText, Phase, isWild } from './engine.js';
import { fitAllHands } from '../../net/hand-layout.js';
import { stripGuandanChrome } from '../../net/strip-gd-chrome.js';
import { resolveTeaRules, gdLevelsFor } from '/vendor/common/tea-rules.js';
import { bestGuanDanHand, selectGuanDanPlay, listCandidatePlays, compareGuanDanHands } from '/vendor/guandan-engine/index.js';
import { gdNextHint, gdViewModel, gdCardFace } from '../../net/gd-p0.js?v=cgp0a';

let _instance = null;

/** P0: 升级数读中央配置（离线/单机与联机一致；window.__teaRules 由 app.js 解析，含 ?rules= 预览覆盖） */
function gdLevels() {
  const r = (typeof window !== 'undefined' && window.__teaRules) || resolveTeaRules();
  return { double_down: gdLevelsFor('double_down', r), one_three: gdLevelsFor('one_three', r), one_four: gdLevelsFor('one_four', r) };
}

export function createGuanDanUI(options = {}) {
  if (_instance) {
    _instance.setOptions(options);
    return _instance;
  }

  const opts = {
    onSettle: options.onSettle || (() => {}),
    onExit: options.onExit || (() => {}),
    getStake: options.getStake || (() => ({ stake: 100, label: '掼蛋', currency: 'ingot' })),
  };

  let table = null;
  let career = null;
  let aiTimer = null;
  let turnTimer = null;
  let turnLeft = 15;
  let roomLabel = '掼蛋';
  let selected = new Set();
  let feedback = '';
  let settleReported = false;
  let prevFinish = null;
  let suitFilter = null;
  let arrangeMode = 'auto';
  let rawOrder = [];
  let online = false;
  let serverSnap = null;
  // P0-08 v2 skin state (passes this trick + hint cycle)
  let passedSeats = new Set();
  let prevTurn = null;
  let hintKey = null;

  const root = document.getElementById('multiGameView');
  if (!root) throw new Error('multiGameView missing');

  const el = {
    root,
    back: root.querySelector('#mgBackBtn'),
    title: root.querySelector('#mgTitle'),
    status: root.querySelector('#mgStatus'),
    sub: root.querySelector('#mgSub'),
    center: root.querySelector('#mgCenter'),
    hand: root.querySelector('#mgHand'),
    actions: root.querySelector('#mgActions'),
    settleRow: root.querySelector('#mgSettleRow'),
    again: root.querySelector('#mgAgainBtn'),
    lobby: root.querySelector('#mgLobbyBtn'),
    modal: root.querySelector('#mgResultModal'),
    seats: [0, 1, 2, 3].map((i) => ({
      panel: root.querySelector(`[data-mg-seat="${i}"]`),
      meta: root.querySelector(`#mgMeta${i}`),
      count: root.querySelector(`#mgCount${i}`),
      play: root.querySelector(`#mgPlay${i}`),
    })),
  };

  const exitToLobby = (e) => {
    if (root.dataset.game !== 'guandan') return;
    e?.preventDefault?.();
    e?.stopPropagation?.();
    stopAi();
    hideResult();
    hide();
    opts.onExit();
  };

  el.back?.addEventListener('click', exitToLobby);
  el.lobby?.addEventListener('click', exitToLobby);
  el.modal?.querySelector('#mgResultLobby')?.addEventListener('click', exitToLobby);
  el.again?.addEventListener('click', (e) => {
    if (root.dataset.game !== 'guandan') return;
    e.preventDefault();
    hideResult();
    startNext();
  });
  el.modal?.querySelector('#mgResultAgain')?.addEventListener('click', (e) => {
    if (root.dataset.game !== 'guandan') return;
    e.preventDefault();
    hideResult();
    startNext();
  });

  function setOptions(next = {}) {
    if (next.onSettle) opts.onSettle = next.onSettle;
    if (next.onExit) opts.onExit = next.onExit;
    if (next.getStake) opts.getStake = next.getStake;
    if (next.onPlay) opts.onPlay = next.onPlay;
    if (next.onPass) opts.onPass = next.onPass;
    if (next.onRematch) opts.onRematch = next.onRematch;
    if (next.onTrustee) opts.onTrustee = next.onTrustee;
    if (typeof next.online === 'boolean') online = next.online;
  }

  function ensureChrome() {
    let bg = root.querySelector('.gd-yard-bg');
    if (!bg) {
      bg = document.createElement('div');
      bg.className = 'gd-yard-bg';
      bg.setAttribute('aria-hidden', 'true');
      root.querySelector('.mg-table')?.prepend(bg);
    }
    let tableTop = root.querySelector('.gd-stone-table');
    if (!tableTop) {
      tableTop = document.createElement('div');
      tableTop.className = 'gd-stone-table';
      tableTop.setAttribute('aria-hidden', 'true');
      root.querySelector('.mg-table')?.prepend(tableTop);
    }
    if (!root.querySelector('.gd-level-chip')) {
      const chip = document.createElement('div');
      chip.className = 'gd-level-chip';
      chip.innerHTML = '<small>级牌</small><b data-gd-level>5</b>';
      root.appendChild(chip);
    }
    if (!root.querySelector('.gd-remain-meter')) {
      const meter = document.createElement('div');
      meter.className = 'gd-remain-meter';
      meter.setAttribute('data-gd-meter', '');
      root.appendChild(meter);
    }
    if (!root.querySelector('.gd-toolbar')) {
      const bar = document.createElement('div');
      bar.className = 'gd-toolbar';
      bar.innerHTML = `
        <div class="gd-suit-bar" data-gd-suits>
          <button type="button" data-gd-suit="4">♠</button>
          <button type="button" data-gd-suit="2">♣</button>
          <button type="button" data-gd-suit="1">♦</button>
          <button type="button" data-gd-suit="3">♥</button>
        </div>
        <button type="button" class="gd-tool-restore" data-gd-restore>恢复</button>
        <button type="button" class="gd-tool-sort" data-gd-sort>一键理牌</button>
      `;
      const dockCreate = root.querySelector('.mg-hand-dock');
      if (dockCreate) dockCreate.insertBefore(bar, dockCreate.firstChild);
      else root.appendChild(bar);
      bar.querySelectorAll('[data-gd-suit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const s = Number(btn.getAttribute('data-gd-suit'));
          suitFilter = suitFilter === s ? null : s;
          render();
        });
      });
      bar.querySelector('[data-gd-restore]')?.addEventListener('click', () => {
        arrangeMode = 'raw';
        render();
      });
      bar.querySelector('[data-gd-sort]')?.addEventListener('click', () => {
        arrangeMode = 'auto';
        render();
      });
    }
    if (!root.querySelector('.gd-streak-chip')) {
      const streak = document.createElement('div');
      streak.className = 'gd-streak-chip';
      streak.innerHTML = '<small>连胜</small><b data-gd-streak>0</b>';
      streak.setAttribute('aria-label', '连胜');
      root.appendChild(streak);
    }
    if (!root.querySelector('.gd-active-chip')) {
      const act = document.createElement('div');
      act.className = 'gd-active-chip';
      act.innerHTML = '<small>活跃</small><b data-gd-active>1/3</b>';
      act.setAttribute('aria-label', '活跃');
      root.appendChild(act);
    }
    if (!root.querySelector('.gd-again-pill')) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'gd-again-pill';
      pill.hidden = true;
      pill.textContent = '再来一局';
      pill.addEventListener('click', () => {
        hideResult();
        startNext();
      });
      root.appendChild(pill);
    }
    // 拇指区：理牌/恢复贴手牌上方，不要挂在顶栏
    const dock = root.querySelector('.mg-hand-dock');
    const bar = root.querySelector('.gd-toolbar');
    if (dock && bar && bar.parentElement !== dock) {
      dock.insertBefore(bar, dock.firstChild);
    }
  }

  function show() {
    ensureChrome();
    root.hidden = false;
    root.removeAttribute('hidden');
    root.dataset.game = 'guandan';
    root.classList.remove('zjh-active', 'mj-2p', 'mj-4p');
    root.classList.add('gd-active', 'gd-4p', 'gd-yard', 'play9ui2c', 'play9ui2d');
    document.documentElement.classList.add('table-stage-gd');
    document.body?.classList.add('table-stage-gd');
    document.querySelector('.lobby-shell')?.classList.add('table-active', 'multi-active');
    root.style.pointerEvents = 'auto';
    root.style.display = 'flex';
    root.style.visibility = 'visible';
    root.style.zIndex = '200';
    el.seats.forEach((s) => {
      if (!s.panel) return;
      s.panel.hidden = false;
      s.panel.removeAttribute('hidden');
      s.panel.style.display = '';
      s.panel.style.visibility = 'visible';
    });
    const stage = document.querySelector('.lobby-stage');
    if (stage) {
      stage.style.display = 'none';
      stage.style.visibility = 'hidden';
      stage.style.pointerEvents = 'none';
    }
    const topbar = document.querySelector('.topbar');
    if (topbar) topbar.style.display = 'none';
  }

  function hide() {
    stopAi();
    try { window.dispatchEvent(new CustomEvent('tp:gd-hide')); } catch (_) { /* ignore */ }
    hideResult();
    stripGuandanChrome(root);
    if (el.hand) el.hand.innerHTML = '';
    root.hidden = true;
    root.setAttribute('hidden', '');
    document.documentElement.classList.remove('table-stage-gd');
    document.body?.classList.remove('table-stage-gd');
    root.classList.remove('gd-active', 'gd-4p', 'gd-yard', 'gd-settling', 'play9ui2c', 'play9ui2d', 'mj-4p', 'mj-2p', 'zjh-active');
    delete root.dataset.game;
    root.style.zIndex = '';
    root.style.pointerEvents = 'none';
    root.style.display = 'none';
    document.querySelector('.lobby-shell')?.classList.remove('table-active', 'multi-active');
    const stage = document.querySelector('.lobby-stage');
    if (stage) {
      stage.style.pointerEvents = 'auto';
      stage.style.display = '';
      stage.style.visibility = '';
    }
    const topbar = document.querySelector('.topbar');
    if (topbar) topbar.style.setProperty('display', 'none', 'important');
  }

  function stopAi() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    if (turnTimer) {
      clearInterval(turnTimer);
      turnTimer = null;
    }
  }

  function getSnap() {
    if (online && serverSnap) return serverSnap;
    return table ? table.snapshot(0) : null;
  }

  /** Colyseus push — map publicState into UI snapshot shape */
  function applyServerSnap(snap) {
    if (!snap) return;
    online = true;
    // Normalize: ensure hands[0] is my visible hand
    const hands = snap.hands
      || [snap.myHand || [], [], [], []].map((h, i) => (i === 0 ? h : (h || []).map((c) => (c.hidden != null ? c : { id: c.id || i, hidden: true }))));
    serverSnap = {
      phase: snap.phase === 'match' ? 'play' : snap.phase, // keep table chrome during match seats fill
      matchPhase: snap.phase === 'match',
      currentRank: snap.currentRank ?? 2,
      currentSeat: snap.currentSeat ?? 0,
      leadSeat: snap.leadSeat ?? 0,
      lastPlay: snap.lastPlay || null,
      seatPlays: snap.seatPlays || [null, null, null, null],
      remainMeter: snap.remainMeter || {},
      finished: snap.finished || [],
      hands,
      handCounts: snap.handCounts || hands.map((h) => (Array.isArray(h) ? h.filter((c) => !c.hidden).length || h.length : 0)),
      names: snap.names || ['茶馆', '茶友A', '茶友B', '茶友C'],
      message: snap.phase === 'match' ? '' : (snap.message || snap.status || ''),
      stake: snap.stake,
      tribute: null,
      returnable: [],
      settlement: snap.settlement || null,
      lastRecord: snap.lastRecord || null,
      active: snap.active || [],
      humanTurn: !!(snap.humanTurn || snap.isHumanTurn),
      humanReturn: false,
      myTrustee: !!snap.myTrustee,
      myFullTrustee: !!snap.myFullTrustee,
      myTeam: Number.isInteger(snap.myTeam) ? snap.myTeam : 0,
      turn: snap.turn || null,
      serverNow: snap.serverNow || 0,
      offlineSeats: snap.offlineSeats || [],
    };
    if (snap.phase === 'match') {
      serverSnap.phase = 'play';
      serverSnap.humanTurn = false;
      serverSnap.handCounts = (snap.seats || []).map((s) => (s && !s.empty ? 27 : 0));
      if (!serverSnap.handCounts.some(Boolean)) serverSnap.handCounts = [0, 0, 0, 0];
    }
    if (!rawOrder.length && serverSnap.hands?.[0]) {
      rawOrder = (serverSnap.hands[0] || []).filter((c) => !c.hidden).map((c) => c.id);
    }
    if (serverSnap.phase === Phase.SETTLE) showSettle(serverSnap);
    else render();
  }

  function startOnline() {
    const st = opts.getStake() || {};
    roomLabel = st.label || '掼蛋';
    online = true;
    settleReported = false;
    selected = new Set();
    feedback = '';
    suitFilter = null;
    arrangeMode = 'raw';
    rawOrder = [];
    table = null;
    career = null;
    show();
    if (el.status) el.status.textContent = '';
    if (serverSnap) render();
  }

  function start() {
    if (online || opts.online) {
      startOnline();
      return;
    }
    const st = opts.getStake() || {};
    roomLabel = st.label || '掼蛋';
    settleReported = false;
    selected = new Set();
    feedback = '';
    prevFinish = null;
    suitFilter = null;
    arrangeMode = 'raw';
    rawOrder = [];
    career = null;
    table = createGuanDanTable({
      stake: st.stake ?? 100,
      team0Level: st.level ?? 2,
      team1Level: 2,
      skipTribute: true,
      levels: gdLevels(),
    });
    career = table.career;
    table.start({ skipTribute: true });
    captureRawOrder();
    show();
    render();
    scheduleAi();
  }

  function startNext() {
    if (online) {
      settleReported = false;
      selected = new Set();
      if (typeof opts.onRematch === 'function') {
        Promise.resolve(opts.onRematch()).catch((e) => {
          if (el.status) el.status.textContent = e?.message || '再来一局失败';
        });
      }
      return;
    }
    if (!table || table.snapshot(0).settlement.gameOver) {
      start();
      return;
    }
    settleReported = false;
    selected = new Set();
    suitFilter = null;
    arrangeMode = 'raw';
    const last = table.snapshot(0).lastRecord;
    prevFinish = last?.finishOrder || prevFinish;
    table = createGuanDanTable({
      stake: (opts.getStake() || {}).stake ?? 100,
      settlement: career || table.career,
      prevFinishOrder: prevFinish,
      skipTribute: false,
    });
    career = table.career;
    table.start({ prevFinishOrder: prevFinish, skipTribute: !prevFinish });
    captureRawOrder();
    show();
    render();
    scheduleAi();
  }

  function captureRawOrder() {
    const snap = table?.snapshot(0);
    rawOrder = (snap?.hands?.[0] || []).filter((c) => !c.hidden).map((c) => c.id);
  }

  function scheduleAi() {
    stopAi();
    if (online) return;
    if (!table) return;
    const snap = table.snapshot(0);
    if (snap.phase === Phase.SETTLE) {
      showSettle(snap);
      return;
    }
    startTurnClock(snap);
    if (snap.phase === Phase.TRIBUTE) {
      if (snap.humanReturn) {
        render();
        return;
      }
      aiTimer = setTimeout(() => {
        table.aiAct(snap.tribute?.pendingReturns?.[0]?.from ?? 1);
        render();
        scheduleAi();
      }, 400);
      return;
    }
    if (snap.phase === Phase.PLAY && snap.currentSeat !== 0) {
      const seat = snap.currentSeat;
      aiTimer = setTimeout(() => {
        table.aiAct(seat);
        render();
        scheduleAi();
      }, 480 + Math.random() * 420);
    }
  }

  function startTurnClock(snap) {
    turnLeft = 15;
    if (turnTimer) clearInterval(turnTimer);
    if (snap.phase !== Phase.PLAY) return;
    turnTimer = setInterval(() => {
      turnLeft -= 1;
      const clock = root.querySelector('.gd-clock');
      if (clock) clock.textContent = String(Math.max(0, turnLeft));
      if (turnLeft <= 0) {
        clearInterval(turnTimer);
        turnTimer = null;
        if (snap.currentSeat === 0 && table?.snapshot(0).humanTurn) {
          const r = table.act(0, null);
          if (!r.ok) {
            const h = table.hint(0);
            const hand = (table.snapshot(0).hands[0] || []).filter((c) => !c.hidden);
            let cards = [];
            if (h?.cards?.length) {
              cards = h.cards.map((c) => hand.find((x) => x.id === c.id)).filter(Boolean);
            }
            if (cards.length) table.act(0, cards);
          }
          selected = new Set();
          feedback = '';
          render();
          scheduleAi();
        }
      }
    }, 1000);
  }

  function rankLabel(r) {
    const m = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小', 17: '大' };
    return m[r] || String(r);
  }

  function cardFace(c, currentRank) {
    const t = cardText(c);
    const wild = isWild(c, currentRank);
    const red = c.suit === 1 || c.suit === 3 || c.rank === 17;
    let rank = t;
    let suit = '';
    if (c.rank === 16) rank = 'JOK';
    else if (c.rank === 17) rank = 'JOK';
    else {
      suit = t.match(/[♠♥♣♦]/)?.[0] || '';
      rank = t.replace(/[♠♥♣♦]/g, '') || String(c.rank);
    }
    return { rank, suit, red, wild, joker: c.rank >= 16, bigJoker: c.rank === 17 };
  }

  function cardHtml(c, opts = {}) {
    const { selectable, selectedOn, currentRank, dim } = opts;
    const face = cardFace(c, currentRank);
    const cls = [
      'gd-card',
      face.red ? 'is-red' : '',
      face.wild ? 'is-wild' : '',
      face.joker ? 'is-joker' : '',
      face.bigJoker ? 'is-big' : '',
      selectable ? 'is-sel' : '',
      selectedOn ? 'is-on' : '',
      dim ? 'is-dim' : '',
    ].filter(Boolean).join(' ');
    const title = `${cardText(c)}${face.wild ? ' · 逢人配' : ''}`;
    if (face.joker) {
      return `<button type="button" class="${cls}" data-card-id="${c.id}" ${selectable ? '' : 'disabled'} aria-pressed="${Boolean(selectedOn)}" title="${title}">
        <span class="gd-joker-mark">${face.bigJoker ? '大王' : '小王'}</span>
      </button>`;
    }
    return `<button type="button" class="${cls}" data-card-id="${c.id}" ${selectable ? '' : 'disabled'} aria-pressed="${Boolean(selectedOn)}" title="${title}">
      <span class="gd-rank">${face.rank}${face.wild ? '<i>★</i>' : ''}</span>
      <span class="gd-suit">${face.suit}</span>
    </button>`;
  }

  function groupHand(hand, currentRank) {
    const map = new Map();
    const seen = [];
    const src = arrangeMode === 'raw'
      ? [...hand].sort((a, b) => rawOrder.indexOf(a.id) - rawOrder.indexOf(b.id))
      : [...hand].sort((a, b) => {
        const bomb = (hand.filter((x) => x.rank === b.rank).length >= 4 ? 1 : 0)
          - (hand.filter((x) => x.rank === a.rank).length >= 4 ? 1 : 0);
        if (bomb) return bomb;
        if (a.rank !== b.rank) return b.rank - a.rank;
        return a.suit - b.suit;
      });
    for (const c of src) {
      if (!map.has(c.rank)) {
        map.set(c.rank, []);
        seen.push(c.rank);
      }
      map.get(c.rank).push(c);
    }
    if (arrangeMode === 'auto') {
      seen.sort((a, b) => {
        const ca = map.get(a).length;
        const cb = map.get(b).length;
        const ba = ca >= 4 ? 1 : 0;
        const bb = cb >= 4 ? 1 : 0;
        if (ba !== bb) return bb - ba;
        if ((a >= 16) !== (b >= 16)) return a >= 16 ? -1 : 1;
        if (a === currentRank && b !== currentRank) return -1;
        if (b === currentRank && a !== currentRank) return 1;
        return b - a;
      });
    }
    return seen.map((r) => ({ rank: r, cards: map.get(r) }));
  }

  function goldFor(seat, snap) {
    const base = 500;
    const d = snap.phase === Phase.SETTLE ? (snap.lastRecord?.deltas?.[seat] || 0) : 0;
    return Math.max(0, base + d);
  }

  function renderMeter(snap) {
    const meter = root.querySelector('[data-gd-meter]');
    if (!meter) return;
    const m = snap.remainMeter || {};
    const items = [
      ['大', 17], ['小', 16], [rankLabel(snap.currentRank) + '★', snap.currentRank],
      ['A', 14], ['K', 13], ['Q', 12], ['J', 11],
    ];
    meter.innerHTML = items.map(([lab, r], i) => (
      `<span class="gd-m-item ${i === 2 ? 'is-level' : ''}"><small>${lab}</small><b>${m[r] ?? 0}</b></span>`
    )).join('');
  }

  function render() {
    const snap = getSnap();
    if (!snap) return;
    const settling = snap.phase === Phase.SETTLE;
    root.classList.toggle('gd-settling', settling);
    if (el.title) el.title.textContent = roomLabel;
    const lvChip = root.querySelector('[data-gd-level]');
    if (lvChip) lvChip.textContent = rankLabel(snap.currentRank);
    renderMeter(snap);
    root.querySelectorAll('[data-gd-suit]').forEach((b) => {
      b.classList.toggle('is-on', suitFilter === Number(b.getAttribute('data-gd-suit')));
    });
    const pill = root.querySelector('.gd-again-pill');
    if (pill) {
      pill.hidden = !settling;
      pill.textContent = snap.settlement?.gameOver ? '开始新一盘' : '再来一局';
    }
    const bar = root.querySelector('.gd-toolbar');
    if (bar) bar.hidden = settling;
    bar?.querySelector('[data-gd-restore]')?.classList.toggle('is-on', arrangeMode === 'raw');
    bar?.querySelector('[data-gd-sort]')?.classList.toggle('is-on', arrangeMode === 'auto');

    const places = ['头游', '二游', '三游', '末游'];
    for (let i = 0; i < 4; i++) {
      const s = el.seats[i];
      if (!s.panel) continue;
      const isTurn = snap.currentSeat === i && snap.phase === Phase.PLAY;
      s.panel.classList.toggle('is-turn', isTurn);
      s.panel.classList.toggle('is-self', i === 0);
      s.panel.classList.toggle('is-partner', i === 2);
      const place = snap.finished.indexOf(i);
      if (s.meta) {
        const gold = goldFor(i, snap);
        const d = snap.lastRecord?.deltas?.[i];
        s.meta.innerHTML =
          `<span class="gd-gold">${gold}</span>`
          + (settling && d != null ? `<em class="gd-delta gd-score-3d ${d >= 0 ? 'pos' : 'neg'}" data-gd-score>${d > 0 ? '+' : ''}${d}</em>` : '')
          + (settling && place >= 0 ? `<span class="gd-place p${place}" data-gd-place="${place}">${places[place]}</span>` : '');
      }
      if (s.count) {
        s.count.textContent = `${snap.handCounts[i] ?? 0}`;
        s.count.hidden = settling;
      }
      if (s.play) {
        if (settling && place === 0 && snap.lastRecord) {
          s.play.innerHTML = '';
        } else if (isTurn) {
          s.play.innerHTML = `<span class="gd-clock" aria-label="倒计时">${turnLeft}</span>`;
        } else {
          const played = snap.seatPlays?.[i]?.cards || [];
          s.play.innerHTML = played.length
            ? `<div class="gd-played">${played.map((c) => cardHtml(c, { currentRank: snap.currentRank })).join('')}</div>`
            : '';
        }
      }
    }

    const hand = (snap.hands?.[0] || []).filter((card) => !card.hidden);
    const chosen = hand.filter((card) => selected.has(card.id));
    const returnable = new Set((snap.returnable || []).map((card) => card.id));
    const previous = previousPlay(snap);
    const parsed = snap.humanTurn && chosen.length
      ? selectGuanDanPlay(chosen, snap.currentRank, previous)
      : null;
    if (el.center) {
      if (settling) {
        el.center.innerHTML = `<div class="gd-center-tip">${snap.message}</div>`;
      } else if (snap.phase === Phase.TRIBUTE) {
        el.center.innerHTML = `<div class="gd-center-tip">${snap.message || '进贡'}</div>`;
      } else {
        el.center.innerHTML = '';
      }
    }

    if (el.hand) {
      if (!rawOrder.length) rawOrder = hand.map((c) => c.id);
      const canSel = snap.humanTurn || snap.humanReturn;
      const groups = groupHand(hand, snap.currentRank);
      el.hand.className = 'mg-hand gd-hand-cols';
      el.hand.hidden = settling;
      el.hand.innerHTML = groups.map((g) => {
        const bomb = g.cards.length >= 4;
        const dimCol = suitFilter != null && g.cards.every((c) => c.suit !== suitFilter && c.rank < 16);
        return `<div class="gd-col ${bomb ? 'is-bomb' : ''}">`
          + g.cards.map((c) => cardHtml(c, {
            selectable: canSel && (!snap.humanReturn || returnable.has(c.id)),
            selectedOn: selected.has(c.id),
            currentRank: snap.currentRank,
            dim: dimCol || (suitFilter != null && c.suit !== suitFilter && c.rank < 16),
          })).join('')
          + (bomb ? `<span class="gd-bomb-tag">${g.cards.length === 4 ? '「四炸」' : '「' + g.cards.length + '炸」'}</span>` : '')
          + `</div>`;
      }).join('');
      el.hand.querySelectorAll('[data-card-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          const id = btn.dataset.cardId;
          feedback = '';
          if (selected.has(id)) selected.delete(id);
          else if (snap.humanReturn) selected = new Set([id]);
          else selected.add(id);
          render();
        });
      });
    }

    if (el.actions) {
      el.actions.innerHTML = '';
      const act = (cards) => {
        if (online) {
          selected.clear();
          feedback = '';
          render();
          Promise.resolve(cards ? opts.onPlay?.(cards.map((card) => card.id)) : opts.onPass?.())
            .catch(() => {
              feedback = '操作未提交，请重试';
              render();
            });
          return;
        }
        if (!table?.act(0, cards).ok) return;
        selected.clear();
        feedback = '';
        render();
        scheduleAi();
      };
      if (snap.humanTurn) {
        const guidance = parsed ? `已选${parsed.name}`
          : chosen.length ? (snap.lastPlay ? '所选牌无法压过上家' : '所选牌型不合法')
            : snap.lastPlay ? `跟牌 · ${snap.lastPlay.name}` : '自由出牌';
        el.actions.innerHTML = `
          <span class="gd-action-feedback" role="status">${feedback || guidance}</span>
          <button type="button" class="gd-act gd-act-pass" data-gd="pass" ${previous ? '' : 'disabled'}>不出</button>
          <button type="button" class="gd-act gd-act-pass" data-gd="hint">提示</button>
          <button type="button" class="gd-act gd-act-play" data-gd="play" ${parsed ? '' : 'disabled'}>出牌</button>
        `;
        el.actions.querySelector('[data-gd="pass"]').onclick = () => act(null);
        el.actions.querySelector('[data-gd="play"]').onclick = () => act(chosen);
        el.actions.querySelector('[data-gd="hint"]').onclick = hintNow;
      } else if (!online && snap.humanReturn) {
        const fallback = snap.returnable.every((card) => card.rank > 10);
        el.actions.innerHTML = `
          <span class="gd-action-feedback" role="status">${fallback ? '没有 10 或以下的牌，须还最小牌' : '请选择一张 10 或以下的牌'}</span>
          <button type="button" class="gd-act gd-act-play" data-gd="return" ${chosen.length ? '' : 'disabled'}>确认还贡</button>
        `;
        el.actions.querySelector('[data-gd="return"]').onclick = () => {
          if (!table.humanReturnTribute(chosen[0]?.id).ok) return;
          selected.clear();
          captureRawOrder();
          render();
          scheduleAi();
        };
      }
    }
    if (el.settleRow) el.settleRow.hidden = !settling;
    if (el.modal) el.modal.hidden = true;
    emitGdState(snap);
    try {
      requestAnimationFrame(() => {
        try { fitAllHands(root); } catch (_) {}
      });
    } catch (_) {}
  }

  /* ---------- P0-08: v2 skin feed + actions (skin never owns rules) ---------- */
  function trackPasses(snap) {
    if (!snap.lastPlay || snap.phase !== Phase.PLAY) { passedSeats = new Set(); prevTurn = snap.currentSeat; return; }
    if (prevTurn != null && prevTurn !== snap.currentSeat && prevTurn !== snap.lastPlay.seat && !snap.seatPlays?.[prevTurn]) passedSeats.add(prevTurn);
    if (snap.seatPlays) snap.seatPlays.forEach((p, i) => { if (p) passedSeats.delete(i); });
    prevTurn = snap.currentSeat;
  }
  function orderedHand(snap) {
    const hand = (snap.hands?.[0] || []).filter((c) => !c.hidden);
    return groupHand(hand, snap.currentRank).flatMap((g) => g.cards);
  }
  function clockLeft(snap) {
    if (online && snap.turn?.deadline) {
      const skew = snap.serverNow ? Date.now() - snap.serverNow : 0;
      return Math.max(0, Math.ceil((snap.turn.deadline + skew - Date.now()) / 1000));
    }
    return turnLeft;
  }
  function emitGdState(snap) {
    try {
      trackPasses(snap);
      const vm = gdViewModel(snap, { turnLeft: clockLeft(snap), passedSeats: [...passedSeats] });
      const hand = orderedHand(snap).map((c) => ({ id: c.id, ...gdCardFace(c, snap.currentRank) }));
      window.dispatchEvent(new CustomEvent('tp:gd-state', {
        detail: { ...vm, turnEndsAt: vm.clock != null && vm.myTurn ? Date.now() + vm.clock * 1000 : null, hand, remainMeter: snap.remainMeter || {}, selected: [...selected], canSelect: Boolean(snap.humanTurn || snap.humanReturn), arrangeMode, roomLabel, online },
      }));
    } catch (_) { /* skin hook only */ }
  }
  function previousPlay(snap) {
    if (!snap.lastPlay || snap.lastPlay.seat === 0) return null;
    return snap.lastPlay.comparison || bestGuanDanHand(snap.lastPlay.cards, snap.currentRank);
  }

  function hintNow() {
    const snap = getSnap();
    if (!snap?.humanTurn) return false;
    const hand = (snap.hands?.[0] || []).filter((card) => !card.hidden);
    const list = listCandidatePlays(hand, snap.currentRank, previousPlay(snap))
      .sort((a, b) => compareGuanDanHands(a, b, snap.currentRank))
      .map((result) => result.cards.map((card) => card.id));
    const keys = new Set();
    const unique = list.filter((ids) => {
      const key = ids.slice().sort().join(',');
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
    const next = gdNextHint(unique, hintKey);
    if (!next) {
      feedback = '没有能压过的牌，请点不出';
      render();
      return false;
    }
    hintKey = next.key;
    selected = new Set(next.ids);
    feedback = '已选可出的牌';
    render();
    const first = el.hand.querySelector('[aria-pressed="true"]');
    if (first) {
      const tray = el.hand.getBoundingClientRect();
      const rect = first.getBoundingClientRect();
      if (rect.left < tray.left || rect.right > tray.right) el.hand.scrollLeft += rect.left - tray.left;
    }
    return true;
  }
  const api = {
    toggle(id) {
      const snap = getSnap();
      if (!snap || !(snap.humanTurn || snap.humanReturn)) return;
      const btn = el.hand?.querySelector(`[data-card-id="${CSS.escape(String(id))}"]`);
      if (btn) btn.click();
    },
    clear() { selected = new Set(); hintKey = null; render(); },
    play() { hintKey = null; el.actions?.querySelector('[data-gd="play"]')?.click(); },
    pass() { hintKey = null; el.actions?.querySelector('[data-gd="pass"]')?.click(); },
    hint: hintNow,
    arrange() { arrangeMode = arrangeMode === 'auto' ? 'raw' : 'auto'; render(); },
    trustee() { root.querySelector('#mgTrusteeBtn')?.click(); },
    exit() { el.back?.click(); },
    state() { return getSnap(); },
  };
  try { window.__tpGd = api; } catch (_) { /* ignore */ }

  function showSettle(snap) {
    const rec = snap.lastRecord;
    if (!rec) return;
    // P0-07: feed the unified v2 settlement page (read-only; buttons proxy #mgResultAgain/#mgResultLobby)
    try {
      window.dispatchEvent(new CustomEvent('tp:gd-settle', {
        detail: {
          kind: 'gd', names: (rec.names || snap.names || []).slice(), deltas: (rec.deltas || []).map((d) => Number(d) || 0),
          finishOrder: (rec.finishOrder || []).slice(), pattern: rec.pattern || rec.progress?.pattern || '', winnerTeam: rec.winnerTeam,
          currentRank: rec.currentRank, nextRank: rec.nextRank, stake: rec.stake || 0, levels: rec.upgrade ?? rec.levels ?? null, round: rec.handIndex ?? rec.round ?? '',
        },
      }));
    } catch (_) { /* skin hook only */ }
    if (!settleReported) {
      settleReported = true;
      opts.onSettle({
        deltas: rec.deltas,
        winner: rec.winnerTeam === 0 ? 0 : 1,
        roomLabel,
        finishOrder: rec.finishOrder,
        pattern: rec.pattern,
      });
    }
    render();
  }

  function hideResult() {
    if (el.modal) el.modal.hidden = true;
    try { window.dispatchEvent(new CustomEvent('tp:gd-settle-hide')); } catch (_) { /* ignore */ }
    root.classList.remove('gd-settling');
    const pill = root.querySelector('.gd-again-pill');
    if (pill) pill.hidden = true;
  }

  _instance = { start, startOnline, hide, show, render, setOptions, startNext, applyServerSnap, getSnap };
  return _instance;
}
