/**
 * 茶馆 v2 · P0-08 掼蛋对局 skin (design: chaguan-ui/p0/guandan-playing.html).
 * Renders an 844×390 stage (letterboxed by uniform scale — never rotated) from the read-only
 * `tp:gd-state` feed of games/guandan/ui.js. Every action proxies window.__tpGd (which drives the
 * legacy controller), so rules / online sync / settlement stay owned by the game module.
 *  - 级牌 HUD「本局打 N」+「配 ♥N 逢人配」 · 我方/对方 level pill · 托管 / 更多
 *  - 4 seats: 队友(top) / 对手(left,right) signs with tag + 张数, played cards, 不出 bubble
 *  - 不出 / 提示 / 钟 / 出牌 · two-row 27-card hand (all tappable) · 理牌 · 聊天
 */
import { cardHTML } from './cards.js';
import { gdHandRows } from '../../net/gd-p0.js?v=cgp0a';

const STAGE_W = 844;
const STAGE_H = 390;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isV2 = () => document.documentElement.getAttribute('data-cg-ui') === 'v2';
let opts = { asset: './public/assets/chaguan-v2/', avatarHTML: () => '', readProfile: () => ({}) };
let vm = null;
let tick = 0;
let toastT = 0;
let meterOn = false;
const PLACES = ['头游', '二游', '三游', '末游'];

const CLK = (t) => `<div class="cgg-clock${t != null && t <= 5 ? ' warn' : ''}"><svg viewBox="0 0 56 60" aria-hidden="true"><circle cx="14" cy="10" r="8" fill="#E65A43" stroke="#8A2216" stroke-width="2"/><circle cx="42" cy="10" r="8" fill="#E65A43" stroke="#8A2216" stroke-width="2"/><circle cx="28" cy="35" r="23" fill="#E65A43" stroke="#8A2216" stroke-width="2.5"/><circle cx="28" cy="35" r="17.5" fill="#FFF6DC" stroke="#8A2216" stroke-width="1.5"/><path d="M18 57l-4 3M38 57l4 3" stroke="#8A2216" stroke-width="3" stroke-linecap="round"/></svg><div class="t" data-cgg-clock>${t ?? ''}</div></div>`;

const SEAT_POS = {
  2: { ch: 'char-master', char: 'left:396px;top:46px;height:110px', sh: 'left:382px;top:150px;width:80px', sign: 'left:456px;top:86px', played: 'left:402px;top:164px', bub: 'left:470px;top:40px' },
  3: { ch: 'char-waiter', char: 'left:98px;top:78px;height:138px', sh: 'left:84px;top:210px;width:100px', sign: 'left:178px;top:132px', played: 'left:172px;top:72px', bub: 'left:168px;top:64px' },
  1: { ch: 'char-teagirl', char: 'left:706px;top:78px;height:140px', sh: 'left:690px;top:210px;width:100px', sign: 'left:608px;top:132px', played: 'left:604px;top:72px', bub: 'left:620px;top:64px' },
};

function cardOf(f, w, cls = '') {
  return cardHTML(f.rank, f.suit, { w, cls: `${cls}${f.wild ? ' wildcard' : ''}`, style: 'position:relative' });
}

/** Pure: stage HTML for a view model (exported for tests). */
export function guandanStageHTML(v, { asset = opts.asset, avatarHTML = opts.avatarHTML, coins = '', myName = '', adText = '' } = {}) {
  const sel = new Set(v.selected || []);
  const seat = (i) => {
    const s = v.seats[i];
    const p = SEAT_POS[i];
    const played = s.played.length
      ? `<div class="cgg-played" style="${p.played}">${s.played.map((f) => cardOf(f, 34)).join('')}</div>` : '';
    return `<div class="cg-gshadow" style="${p.sh}"></div>
      <img class="cgg-char${s.offline ? ' off' : ''}" src="${asset}${p.ch}.webp" style="${p.char}" alt="">
      <div class="cgg-sign${s.mate ? ' mate' : ''}${s.isTurn ? ' turn' : ''}" style="${p.sign}"><div class="nm"><i class="cgg-tm${s.mate ? '' : ' o'}">${s.tag}</i>${esc(s.name)}</div><div class="ct"><i class="cb"></i><b>${esc(s.count)}<small>张</small></b></div>${s.place >= 0 ? `<i class="cgg-place p${s.place}">${PLACES[s.place]}</i>` : ''}</div>
      ${played}${s.passed ? `<div class="cgg-bubble" style="${p.bub}">不出</div>` : ''}
      ${s.isTurn ? `<div class="cgg-turnclock" style="${p.bub}">${CLK(v.clock)}</div>` : ''}`;
  };
  const lay = gdHandRows(v.hand);
  const hand = v.hand.map((c, i) => {
    const L = lay[i];
    const on = sel.has(c.id);
    return `<button type="button" class="cgg-hc${on ? ' on' : ''}" data-cgg-card="${esc(c.id)}" aria-pressed="${on}" aria-label="${esc(c.rank)}${esc(c.suit)}" style="left:${L.x}px;top:${L.y - (on ? 16 : 0)}px;z-index:${L.z}"${v.canSelect ? '' : ' tabindex="-1"'}>${cardOf(c, 48, on ? 'sel' : '')}</button>`;
  }).join('');
  const me = v.seats[0];
  const mine = me.played.length && !v.myTurn ? `<div class="cgg-played cgg-mine" style="left:50%;top:214px">${me.played.map((f) => cardOf(f, 34)).join('')}</div>` : '';
  const actions = v.myTurn && !v.trustee ? `<div class="cgg-actions">
      <button type="button" class="cg-btn cg-btn-gold cgg-b${v.canPass ? '' : ' cg-off'}" data-cgg="pass"${v.canPass ? '' : ' disabled aria-disabled="true"'}>不出</button>
      <button type="button" class="cg-btn cg-btn-gold cgg-b" data-cgg="hint">提示</button>
      ${CLK(v.clock)}
      <button type="button" class="cg-btn cg-btn-jade cgg-b wide${sel.size ? '' : ' cg-off'}" data-cgg="play">出牌</button></div>` : '';
  const trow = v.trustee ? `<div class="cgg-trow"><span class="msg">托管中 · 系统正在代你出牌</span><button type="button" class="cg-btn cg-btn-jade cgg-b" data-cgg="trustee">取消托管</button></div>` : '';
  return `<div class="cg-stage cgg-stage">
    <img class="cg-bg cgg-bg" src="${asset}bg-xiangqi.webp" alt=""><div class="cgg-veil"></div>
    <button type="button" class="cg-ibtn cgg-back" data-cgg="exit" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="cgg-lvl">本局打<span class="n">${esc(v.rankLabel)}</span><span class="w"><b>配</b>${esc(v.wildLabel)} 逢人配</span></div>
    <div class="cgg-teams"><span>我方 <b>${esc(v.myLevel)}</b></span><span class="o">对方 <b>${esc(v.oppLevel)}</b></span></div>
    <div class="cgg-tr"><button type="button" class="cgg-pill${v.trustee ? ' on' : ''}" data-cgg="trustee">托管</button><button type="button" class="cg-ibtn" data-cgg="more" aria-label="更多"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2" fill="#F7F3EA"/><circle cx="12" cy="12" r="1.2" fill="#F7F3EA"/><circle cx="19" cy="12" r="1.2" fill="#F7F3EA"/></svg></button></div>
    <div class="cgg-ad brand-slot brand-surface-table" data-ad-slot="multi-table-center" data-cg-mirror="1" aria-hidden="true">${esc(adText || '品牌位')}</div>
    ${seat(2)}${seat(3)}${seat(1)}
    <div class="cg-gshadow" style="left:2px;top:338px;width:104px"></div>
    <img class="cgg-char" src="${asset}char-spirit.webp" style="left:8px;top:196px;height:150px" alt="">
    ${mine}${actions}${trow}
    <div class="cgg-hand" data-cgg-hand>${hand}</div>
    <div class="cg-plate cgg-me"><div class="cg-avt">${avatarHTML(myName)}</div><div><div class="nm"><i class="cgg-tm">我方</i>${esc(myName || me.name)}</div><div class="cn cg-num"><i class="cg-coin"></i>${esc(coins)}</div></div>${me.place >= 0 ? `<i class="cgg-place p${me.place}">${PLACES[me.place]}</i>` : ''}</div>
    <div class="cgg-rt"><button type="button" class="cgg-sort${v.arrangeMode === 'auto' ? ' on' : ''}" data-cgg="arrange">理牌</button><button type="button" class="cgg-chat" data-cgg="chat"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>聊天</button></div>
    ${meterOn ? meterHTML(v) : ''}
    <div class="cgg-menu" hidden><button type="button" data-cgg="meter">${meterOn ? '关闭记牌器' : '记牌器'}</button><button type="button" data-cgg="invite">邀请好友</button><button type="button" data-cgg="exit">回大厅</button></div>
    <div class="cgg-toast" data-cgg-toast hidden></div>
  </div>`;
}

function meterHTML(v) {
  const m = v.remainMeter || {};
  const items = [['大', 17], ['小', 16], [`${v.rankLabel}★`, v.rank], ['A', 14], ['K', 13], ['Q', 12], ['J', 11]];
  return `<div class="cgg-meter">${items.map(([l, r], i) => `<span class="${i === 2 ? 'lv' : ''}"><small>${esc(l)}</small><b>${esc(m[r] ?? 0)}</b></span>`).join('')}</div>`;
}

function fitStage(layer) {
  const stage = layer.querySelector('.cg-stage');
  if (!stage) return;
  const k = Math.min((layer.clientWidth || innerWidth) / STAGE_W, (layer.clientHeight || innerHeight) / STAGE_H);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}

function toast(layer, text) {
  const t = layer.querySelector('[data-cgg-toast]');
  if (!t || !text) return;
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 1600);
}

function ensureLayer() {
  let layer = document.getElementById('cgGd');
  if (layer) return layer;
  layer = document.createElement('section');
  layer.id = 'cgGd';
  layer.className = 'cg-stage-layer cgg-layer';
  layer.setAttribute('aria-label', '掼蛋对局');
  layer.hidden = true;
  document.body.appendChild(layer);
  layer.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const api = window.__tpGd;
    if (!t || !api) return;
    const card = t.closest('[data-cgg-card]');
    if (card) { e.preventDefault(); api.toggle(card.getAttribute('data-cgg-card')); return; }
    const b = t.closest('[data-cgg]');
    if (!b) { if (!t.closest('.cgg-hand')) api.clear?.(); return; }
    e.preventDefault();
    const act = b.getAttribute('data-cgg');
    if (b.disabled) return;
    if (act === 'play') { if (!(vm?.selected || []).length) { toast(layer, '请先选牌'); return; } api.play(); }
    else if (act === 'pass') api.pass();
    else if (act === 'hint') api.hint();
    else if (act === 'arrange') api.arrange();
    else if (act === 'trustee') api.trustee();
    else if (act === 'exit') api.exit();
    else if (act === 'chat') toast(layer, '快捷聊天暂未开放');
    else if (act === 'more') layer.querySelector('.cgg-menu')?.toggleAttribute('hidden');
    else if (act === 'meter') { meterOn = !meterOn; paint(); }
    else if (act === 'invite') document.getElementById('mgTableInvite')?.click();
  });
  // keep the hand from scrolling the page (P0-03 parity): the fan always fits, so no pan needed
  layer.addEventListener('touchmove', (e) => { if (e.target instanceof Element && e.target.closest('.cgg-hand')) e.preventDefault(); }, { passive: false });
  window.addEventListener('resize', () => { if (!layer.hidden) fitStage(layer); });
  const st = document.getElementById('mgStatus');
  if (st && 'MutationObserver' in window) {
    new MutationObserver(() => { if (!layer.hidden) toast(layer, st.textContent.trim()); }).observe(st, { childList: true, characterData: true, subtree: true });
  }
  return layer;
}

function paint() {
  const layer = ensureLayer();
  const on = Boolean(isV2() && vm && !vm.settling);
  layer.hidden = !on;
  document.documentElement.classList.toggle('cg-gd-on', on);
  if (!on) return;
  const p = opts.readProfile?.() || {};
  const t = layer.querySelector('[data-cgg-toast]');
  const keep = t && !t.hidden ? t.textContent : '';
  // keep the table-center ad slot visible (mirrors the legacy #multiGameView slot that the skin covers)
  const ad = document.querySelector('#multiGameView [data-ad-slot="multi-table-center"]');
  layer.innerHTML = guandanStageHTML(vm, { coins: p.coins || '', myName: p.name || vm.seats[0].name, adText: ad?.textContent?.trim() || '' });
  if (keep) toast(layer, keep);
  fitStage(layer);
}

function clockTick() {
  if (!vm?.turnEndsAt) return;
  const left = Math.max(0, Math.ceil((vm.turnEndsAt - Date.now()) / 1000));
  document.querySelectorAll('#cgGd [data-cgg-clock]').forEach((n) => { n.textContent = String(left); n.parentElement?.classList.toggle('warn', left <= 5); });
}

export function mountGuandan(o = {}) {
  opts = { ...opts, ...o };
  window.addEventListener('tp:gd-state', (e) => { vm = e.detail || null; paint(); });
  window.addEventListener('tp:gd-hide', () => { vm = null; paint(); });
  if (!tick) tick = setInterval(clockTick, 500);
}
