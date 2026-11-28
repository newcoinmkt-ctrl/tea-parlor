/**
 * 茶馆 v2 · P0 skin layer (reads app.js events only; never owns game logic)
 *  - P0-01 叫分：phase pill「叫分阶段 | 当前最高 N 分 name」、bidcap、按钮「N分」+ 锁、顺序 不叫/1分/2分/钟/3分
 *  - P0-03 出牌条：不出 / 提示 / 钟 / 出牌（首出「不出」由 app.js 隐藏）
 *  - P0-05 断线重连：顶部 sbar（重连中/已重连/已托管）、托管行 + 取消托管、对手掉线 toast + offtag
 *  - P0-06 匹配中：v2 匹配页（2/3 已就位、已等待 00:0N、场次 chips、座位卡、取消匹配）
 * Designs: chaguan-ui/p0/{doudizhu-bidding,doudizhu-reconnect,matching}.html
 */
import { bannerStateFrom } from '../../net/reconnect-state.js?v=cgp0a';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICO = {
  robot: '<svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/></svg>',
  wifioff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M8.5 16.4a5 5 0 017 0M5 12.9a10 10 0 015.2-2.7M12 20h.01M19 12.9a10 10 0 00-3.4-2.2M2 8.8a15 15 0 015.2-3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  lock: '<svg class="cg-lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 3h6"/></svg>',
};
const isV2 = () => document.documentElement.getAttribute('data-cg-ui') === 'v2';
const $ = (s, r = document) => r.querySelector(s);
let ddz = null;
let net = { status: 'online' };
let tick = 0;
let opts = { asset: './public/assets/chaguan-v2/', avatarHTML: () => '' };

function ensure(id, parent, cls, tag = 'div') {
  let el = document.getElementById(id);
  if (!el && parent) {
    el = document.createElement(tag);
    el.id = id;
    el.className = cls;
    el.hidden = true;
    parent.appendChild(el);
  }
  return el;
}

/* ---------------- P0-01 / P0-03 action rows ---------------- */
function reorderRows() {
  const bid = $('#bidControls');
  const bt = $('#bidTimer');
  const b3 = bid?.querySelector('[data-bid="3"]');
  if (bid && bt && b3 && bt.nextElementSibling !== b3) bid.insertBefore(bt, b3);
  const hint = $('#hintButton');
  const tt = $('#turnTimer');
  if (hint && tt && hint.nextElementSibling !== tt) hint.after(tt);
}

function paintBidButtons() {
  document.querySelectorAll('#bidControls [data-bid]').forEach((btn) => {
    const s = Number(btn.getAttribute('data-bid'));
    if (!s) return;
    const off = btn.disabled;
    const want = `${s}分${off ? ICO.lock : ''}`;
    if (btn.dataset.cgLabel !== want) { btn.innerHTML = want; btn.dataset.cgLabel = want; }
    btn.classList.toggle('cg-off', off);
    btn.setAttribute('aria-label', off ? `${s}分（需高于当前最高分）` : `叫${s}分`);
  });
}

function paintBidding() {
  const tv = $('#tableView');
  if (!tv) return;
  const pill = ensure('cgPhase', tv, 'cg-p0-phase');
  const actions = $('#tableView .qq-center-actions');
  const cap = ensure('cgBidCap', actions, 'cg-p0-bidcap');
  const bidding = Boolean(isV2() && ddz && ddz.phase === 'bid' && !tv.hidden);
  if (pill) pill.hidden = !bidding;
  if (cap) cap.hidden = !(bidding && ddz.bidTurn === 0);
  if (!bidding) return;
  const hi = ddz.currentBid > 0 && ddz.highBidder >= 0 ? (ddz.names?.[ddz.highBidder] || '') : '';
  pill.innerHTML = `<i class="dot"></i>叫分阶段<span class="sep">|</span>当前最高 <b>${ddz.currentBid > 0 ? `${ddz.currentBid} 分` : '—'}</b>${hi ? `<span class="who">${esc(hi)}</span>` : (ddz.bidStarter != null ? `<span class="who">${esc(ddz.names?.[ddz.bidStarter] || '')} 首叫</span>` : '')}`;
  if (cap) {
    cap.innerHTML = ddz.currentBid > 0
      ? `<span>需高于 <b>${ddz.currentBid} 分</b> · 叫 <b>3 分</b>直接当地主</span>`
      : `<span>叫 <b>3 分</b>直接当地主 · 三家都不叫${ddz.rules?.allPassPolicy === 'redeal' ? '将重新发牌' : '由首叫者当地主'}</span>`;
  }
  paintBidButtons();
}

/* ---------------- P0-05 reconnect banners ---------------- */
function paintBanners() {
  const tv = $('#tableView');
  if (!tv) return;
  const bar = ensure('cgSbar', tv, 'cg-p0-sbar');
  const toast = ensure('cgNetToast', tv, 'cg-p0-toast');
  const actions = $('#tableView .qq-center-actions');
  const trow = ensure('cgTrow', actions, 'cg-p0-trow');
  const root = document.documentElement;
  const active = Boolean(isV2() && ddz && !tv.hidden && ddz.phase !== 'settle' && ddz.phase !== 'match');
  const st = active ? bannerStateFrom({
    net: ddz.online ? net : { status: 'online' },
    room: { myFullTrustee: ddz.trustee, myTimeoutTrustee: ddz.timeoutTrustee, offlineSeats: ddz.offlineSeats },
    names: ddz.names || [], rules: ddz.rules || {}, myTurn: ddz.myTurn,
  }) : { top: null, trusteeRow: false, offlineSeats: [], toast: null, actionsOff: false };
  if (bar) {
    bar.hidden = !st.top;
    if (st.top) {
      bar.className = `cg-p0-sbar ${st.top.kind}`;
      const lead = st.top.spin ? '<span class="spin"></span>' : st.top.check ? ICO.check : st.top.robot ? `<span class="robot">${ICO.robot}</span>` : '';
      bar.innerHTML = `${lead}<span class="bt">${esc(st.top.title)}</span><span class="sep"></span><span>${esc(st.top.text)}</span>${st.top.countdown ? `<span class="cd">${st.top.countdown}s</span>` : ''}`;
    }
  }
  root.classList.toggle('cg-sbar-on', Boolean(st.top));
  root.classList.toggle('cg-actions-off', Boolean(st.actionsOff));
  if (trow) {
    trow.hidden = !st.trusteeRow;
    if (st.trusteeRow && !trow.dataset.built) {
      trow.dataset.built = '1';
      trow.innerHTML = `<div class="msg"><span class="robot">${ICO.robot}</span>托管中 · 系统正在代你出牌</div><button type="button" class="cg-btn cg-btn-jade" data-cg-untrustee>取消托管</button>`;
    }
  }
  root.classList.toggle('cg-trow-on', Boolean(st.trusteeRow));
  if (toast) {
    toast.hidden = !st.toast;
    if (st.toast) toast.innerHTML = `${ICO.wifioff}${esc(st.toast)}`;
  }
  for (const i of [1, 2]) {
    const panel = document.querySelector(`#tableView .character-panel[data-char="${i}"]`);
    if (!panel) continue;
    const off = st.offlineSeats.includes(i);
    panel.classList.toggle('cg-offline', off);
    let tag = panel.querySelector('.cg-p0-offtag');
    if (off && !tag) {
      tag = document.createElement('div');
      tag.className = 'cg-p0-offtag';
      tag.innerHTML = `<span class="robot">${ICO.robot}</span>掉线 · 托管中`;
      panel.appendChild(tag);
    } else if (!off && tag) tag.remove();
  }
}

/* ---------------- P0-06 matching ---------------- */
let match = null;
function mmss(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
export function matchingHTML(m, { asset = opts.asset, avatarHTML = opts.avatarHTML, now = Date.now() } = {}) {
  const seats = Math.max(1, Number(m.seats) || 3);
  const humans = Math.max(1, Math.min(seats, Number(m.humans) || 1));
  const fail = m.state === 'fail';
  const seatCard = (i) => {
    if (i === 0) return `<div class="cgm-seat me"><div class="cgm-avt">${avatarHTML(m.myName) || `<img src="${asset}avatar-1.webp" alt="">`}</div><div class="nm">${esc(m.myName || '我')}</div><span class="st">${ICO.check}已入座</span></div>`;
    if (i < humans) return `<div class="cgm-seat new"><span class="join">刚刚加入</span><div class="cgm-avt"><img src="${asset}avatar-${i === 1 ? 2 : 3}.webp" alt=""></div><div class="nm">牌友</div><span class="st">${ICO.check}已入座</span></div>`;
    return `<div class="cgm-seat wait"><div class="ph">?</div><div class="nm muted">等待牌友</div><span class="st w">${fail ? '未匹配' : '匹配中…'}</span></div>`;
  };
  const waited = m.startedAt ? now - m.startedAt : 0;
  const maxS = Math.round((Number(m.maxWaitMs) || 3000) / 1000);
  return `<div class="cg-stage cgm-stage${fail ? ' is-fail' : ''}">
    <img class="cgm-bg" src="${asset}bg-doudizhu.webp" alt=""><div class="cgm-veil"></div>
    <button class="cg-ibtn cgm-back" type="button" data-cg-match="cancel" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <img class="cgm-mascot" src="${asset}char-spirit.webp" alt="">
    <div class="cgm-panel">
      <div class="cgm-cnt">${humans} / ${seats} 已就位</div>
      <div class="cgm-hd"><div class="t">${fail ? '' : '<span class="spin"></span>'}${esc(fail ? (m.title || '匹配失败') : '正在匹配牌友…')}</div>
        <div class="cgm-timer">${ICO.clock}已等待<b data-cgm-waited>${mmss(waited)}</b></div></div>
      <div class="cgm-chips"><span class="ch">斗地主 · ${esc(m.variantLabel || '经典玩法')}</span><span class="ch g">${esc(m.tier || '')}场</span><span class="ch">底分 <b>${esc(Number(m.stake || 0).toLocaleString('en-US'))}</b></span>${Number(m.minEntry || 0) > 0 || !m.maxEntry ? `<span class="ch">入场 ≥ <b>${esc(Number(m.minEntry || 0).toLocaleString('en-US'))}</b></span>` : `<span class="ch">携带 ≤ <b>${esc(Number(m.maxEntry).toLocaleString('en-US'))}</b></span>`}</div>
      <div class="cgm-seats">${Array.from({ length: seats }, (_, i) => seatCard(i)).join('')}</div>
      <div class="cgm-ft"><div class="tip">${fail ? esc(m.copy || '') : `最长等待 <b>${maxS} 秒</b>，人数不足将由<b>${esc(m.fillName || '茶馆小二')}</b>补位入座<br>小提示：叫 3 分可直接成为地主`}</div>
        <div class="cgm-btns">${fail ? '<button class="cg-btn cg-btn-gold" type="button" data-cg-match="retry">重试匹配</button>' : ''}<button class="cg-btn cg-btn-glass cgm-cancel" type="button" data-cg-match="cancel">取消匹配</button></div></div>
    </div></div>`;
}
function fitStage(layer) {
  const stage = layer.querySelector('.cg-stage');
  if (!stage) return;
  const k = Math.min((layer.clientWidth || innerWidth) / 844, (layer.clientHeight || innerHeight) / 390);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}
function paintMatch() {
  let layer = document.getElementById('cgMatch');
  const show = Boolean(isV2() && match && match.state !== 'hide');
  if (!layer && !show) return;
  if (!layer) {
    layer = document.createElement('section');
    layer.id = 'cgMatch';
    layer.className = 'cg-stage-layer cg-match-layer';
    layer.setAttribute('role', 'status');
    layer.setAttribute('aria-live', 'polite');
    document.body.appendChild(layer);
    layer.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-cg-match]') : null;
      if (!b) return;
      e.preventDefault();
      const act = b.getAttribute('data-cg-match');
      document.getElementById(act === 'retry' ? 'ddzMatchRetry' : 'ddzMatchCancel')?.click();
    });
    window.addEventListener('resize', () => { if (!layer.hidden) fitStage(layer); });
  }
  layer.hidden = !show;
  document.documentElement.classList.toggle('cg-match-on', show);
  if (!show) return;
  layer.innerHTML = matchingHTML(match);
  fitStage(layer);
}

function paint() {
  try { reorderRows(); paintBidding(); paintBanners(); } catch (err) { console.warn('[cg-p0]', err); }
}

export function mountP0(o = {}) {
  opts = { ...opts, ...o };
  window.addEventListener('tp:ddz-state', (e) => { ddz = e.detail || null; paint(); });
  window.addEventListener('tp:net', (e) => {
    net = e.detail || { status: 'online' };
    paint();
    if (net.status === 'restored') setTimeout(paint, (ddz?.rules?.restoredBannerMs || 2000) + 60);
  });
  window.addEventListener('tp:ddz-match', (e) => { match = e.detail || null; paintMatch(); });
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('[data-cg-untrustee]') : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('trusteeButton')?.click();
  }, true);
  const mask = document.getElementById('ddzMatchMask');
  if (mask) new MutationObserver(() => { if (mask.hidden && match && match.state !== 'hide') { match = { ...match, state: 'hide' }; paintMatch(); } }).observe(mask, { attributes: true, attributeFilter: ['hidden'] });
  clearInterval(tick);
  tick = setInterval(() => {
    if (net.status === 'reconnecting') paint();
    const w = document.querySelector('#cgMatch:not([hidden]) [data-cgm-waited]');
    if (w && match?.startedAt) w.textContent = mmss(Date.now() - match.startedAt);
  }, 500);
}
