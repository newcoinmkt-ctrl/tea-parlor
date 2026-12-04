/**
 * 茶馆 v2 · table skin helpers (2026-11-29 designs). Reads the live DOM only — never owns game logic.
 *  - 斗地主出牌: 木牌名牌 for both opponents (role pill · name · 剩余张数), 底分/倍数 chip text, 记牌器 zero dim, 聊天 quick phrases
 *  - 麻将: see mountMahjong() below (立绘 + 木牌名牌 per seat, 5-column river)
 */
import { fitAllHands } from '../../net/hand-layout.js';
import { jjSkinEnabled, tickMahjongJJ, clearMahjongJJ } from './mahjong-jj.js';

const isV2 = () => document.documentElement.getAttribute('data-cg-ui') === 'v2';
const isLand = () => !!window.matchMedia?.('(orientation: landscape) and (max-height: 520px)')?.matches;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);

const CROWN = '<svg viewBox="0 0 24 24"><path d="M3 18l1.5-10 5 5L12 5l2.5 8 5-5L21 18z" fill="#FFE9A8" stroke="#8A5A18" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const CHAT_ICO = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>';
const PHRASES = ['快点吧，我等到花儿都谢了', '你的牌打得太好了', '合作愉快，下把再战', '不要吵了，专心玩牌'];

/* ---------------- 斗地主 ---------------- */
function syncSign(slot, seat) {
  const panel = slot.querySelector('.qq-char');
  if (!panel) return;
  const name = (panel.querySelector('.char-name-tag')?.textContent || '').trim() || '茶友';
  const roleTxt = (panel.querySelector('.char-role-badge')?.textContent || '').trim();
  const dz = roleTxt.includes('地');
  const nm = roleTxt.includes('农');
  const remain = (panel.querySelector('.remain-count')?.textContent || panel.querySelector('.remain-chips')?.textContent || '').replace(/\D/g, '') || '0';
  const turn = !!panel.querySelector('.player-seat.current-turn') || panel.classList.contains('is-turn');
  const sig = [name, dz, nm, remain, turn].join('|');
  let el = slot.querySelector('.cg-sign');
  if (!el) {
    el = document.createElement('div');
    el.className = 'cg-sign';
    el.dataset.cgSign = String(seat);
    slot.appendChild(el);
  }
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  el.classList.toggle('dz', dz);
  el.classList.toggle('is-turn', turn);
  el.innerHTML = `${dz ? `<div class="role">${CROWN}地主</div>` : ''}<div class="nm">${nm ? '<i class="tg">农</i>' : ''}${esc(name)}</div>`
    + `<div class="ct"><i class="cb"></i><b>${esc(remain)}<small>张</small></b></div>`;
}

function syncChips() {
  const chip = [...document.querySelectorAll('#tableView .qq-room-line > span')].find((n) => /底分/.test(n.textContent || ''));
  if (chip) {
    const t = [...chip.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.includes('·'));
    if (t) t.nodeValue = t.nodeValue.replace(/·/g, '').trim() + ' ';
  }
  const mb = $('#multBadge');
  if (mb && !mb.hidden && !mb.querySelector('b')) {
    const m = /(\d+)\s*倍/.exec(mb.textContent || '');
    if (m) mb.innerHTML = `倍数 <b>×${m[1]}</b>`;
  }
  document.querySelectorAll('#deckMeter .qq-meter-item i').forEach((i) => {
    const z = (i.textContent || '').trim() === '0';
    if (i.classList.contains('is-zero') !== z) i.classList.toggle('is-zero', z);
  });
}

function ensureChat(view) {
  if ($('#cgDdzChat', view)) return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'cgDdzChat'; btn.setAttribute('aria-label', '聊天'); btn.innerHTML = CHAT_ICO;
  const pop = document.createElement('div');
  pop.id = 'cgDdzChatPop'; pop.hidden = true;
  pop.innerHTML = PHRASES.map((t) => `<button type="button" data-say="${esc(t)}">${esc(t)}</button>`).join('');
  view.append(btn, pop);
  btn.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; });
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]');
    if (!b) return;
    pop.hidden = true;
    const old = $('.cg-say', view); if (old) old.remove();
    const s = document.createElement('div'); s.className = 'cg-say'; s.textContent = b.dataset.say; view.appendChild(s);
    setTimeout(() => s.remove(), 2400);
  });
  view.addEventListener('click', (e) => { if (!e.target.closest('#cgDdzChatPop, #cgDdzChat')) pop.hidden = true; });
}


/** Self avatar honouring the 头像 flag (mascot art by default, Telegram photo → initial fallback). */
function selfAvatar(name) {
  if (document.documentElement.getAttribute('data-cg-avatar') === 'tg') {
    let url = '';
    try { url = window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url || ''; } catch (_) { url = ''; }
    if (url) return `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
    return `<span class="cg-ava-initial">${esc((name || '茶').trim().charAt(0) || '茶')}</span>`;
  }
  return '<img src="./public/assets/chaguan-v2/avatar-1.webp" alt="">';
}

function ensureTrustee(view) {
  const src = $('#trusteeButton');
  let btn = $('#cgDdzTrustee', view);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'cgDdzTrustee'; btn.className = 'cg-ddz-trustee';
    btn.addEventListener('click', (e) => { e.stopPropagation(); $('#trusteeButton')?.click(); });
    view.appendChild(btn);
  }
  const t = (src?.textContent || '托管').trim() || '托管';
  if (btn.textContent !== t) btn.textContent = t;
  btn.classList.toggle('on', t.includes('取消'));
  btn.hidden = !src;
}

function syncMePlate(view) {
  const info = view.querySelector('.qq-self-info');
  if (!info) return;
  const name = (info.querySelector('.char-name-tag')?.textContent || '').trim() || '茶馆';
  const roleTxt = (info.querySelector('.char-role-badge')?.textContent || '').trim();
  const coin = ($('#selfBeanDisplay')?.textContent || '').trim();
  const sig = [name, roleTxt, coin].join('|');
  let el = $('#cgMePlate', view);
  if (!el) {
    el = document.createElement('div'); el.id = 'cgMePlate'; el.className = 'cg-me-plate'; view.appendChild(el);
  }
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  const tag = roleTxt.includes('地') ? '<i class="tg dz">地</i>' : roleTxt.includes('农') ? '<i class="tg">农</i>' : '';
  el.innerHTML = `<span class="avt">${selfAvatar(name)}</span>`
    + `<div><div class="nm">${tag}${esc(name)}</div><div class="cn"><i class="coin"></i>${esc(coin)}</div></div>`;
}

function syncDipai(view) {
  const src = $('#bottomCards', view);
  if (!src) return;
  const cards = [...src.querySelectorAll('.mini-card')].map((c) => ({
    r: c.querySelector('.pc-rank')?.textContent || '', s: c.querySelector('.pc-suit')?.textContent || '', red: c.classList.contains('red-card'),
  }));
  let el = $('#cgDipai', view);
  // legacy clears #bottomCards after the first plays; keep showing this round's 底牌 while a landlord is set
  const hasLandlord = !!view.querySelector('.cg-sign.dz, #cgMePlate .tg.dz');
  if (!cards.length && el && el.dataset.sig && el.dataset.sig !== '[]' && hasLandlord) return;
  const sig = JSON.stringify(cards);
  if (!el) { el = document.createElement('div'); el.id = 'cgDipai'; el.className = 'cg-dipai'; view.appendChild(el); }
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  el.hidden = !cards.length;
  el.innerHTML = '底牌<span class="cs">' + cards.map((c) => `<i class="cg-mc${c.red ? ' red' : ''}"><b>${esc(c.r)}</b>${esc(c.s)}</i>`).join('') + '</span>';
}

function tickDdz() {
  const view = $('#tableView');
  if (!view || view.hidden) return;
  ensureChat(view);
  ensureTrustee(view);
  syncSign(view.querySelector('.left-slot'), 1);
  syncSign(view.querySelector('.right-slot'), 2);
  syncChips();
  syncMePlate(view);
  syncDipai(view);
}

export function mountTableV2() {
  const tick = () => {
    const root = document.documentElement;
    const on = isV2() && isLand();
    if (root.classList.contains('cg-land') !== on) root.classList.toggle('cg-land', on);
    if (!on) { root.classList.remove('cg-mj-v2'); clearMahjongJJ(); return; }
    try { tickDdz(); } catch (_) { /* cosmetic only */ }
    try { tickMahjong(); } catch (_) { /* cosmetic only */ }
  };
  setInterval(tick, 300);
  tick();
}

/* ---------------- 麻将 (mahjong-v2, 2026-11-29) ----------------
 * Everything is read from the live mahjong DOM (ui.js owns state): a 3D plane with 5-column tidy
 * discards per seat + 13 backs, compass, 木牌名牌 per seat, info pill, alarm clock beside 碰/杠/胡/过.
 * 4-player 麻将 only (data-game="mahjong" + .mj-4p); 2p / riichi keep the legacy table. */
const WIND_CH = { e: '东', s: '南', w: '西', n: '北' };
const SEAT_ROT = [0, 90, 180, 270]; // me bottom · left · top · right
const CLOCK_SVG = '<svg viewBox="0 0 56 60"><circle cx="14" cy="10" r="8" fill="#E65A43" stroke="#8A2216" stroke-width="2"/><circle cx="42" cy="10" r="8" fill="#E65A43" stroke="#8A2216" stroke-width="2"/><circle cx="28" cy="35" r="23" fill="#E65A43" stroke="#8A2216" stroke-width="2.5"/><circle cx="28" cy="35" r="17.5" fill="#FFF6DC" stroke="#8A2216" stroke-width="1.5"/><path d="M18 57l-4 3M38 57l4 3" stroke="#8A2216" stroke-width="3" stroke-linecap="round"/></svg>';
const BACK_ICO = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';

function mjView() {
  const v = $('#multiGameView');
  if (!v || v.hidden) return null;
  if (v.getAttribute('data-game') !== 'mahjong' || !(v.classList.contains('mj-4p') || v.classList.contains('mj-2p'))) return null;
  return v;
}

function mjSeatInfo(v, i) {
  const seat = v.querySelector(`.mg-seat-${i}`);
  if (!seat || seat.hidden) return null;
  const meta = $(`#mgMeta${i}`, v);
  const name = (meta?.querySelector('strong')?.getAttribute('title') || seat.querySelector('.char-figure')?.alt || `玩家${i}`).replace('（我）', '');
  const dealer = !!meta?.querySelector('.mj-dealer-tag');
  const scoreEl = seat.querySelector('.mj-jj-score');
  const count = parseInt((meta?.querySelector('.mg-meta-count')?.textContent || '').replace(/\D/g, ''), 10);
  const turn = !!meta?.querySelector('.mg-meta-turn') || seat.classList.contains('is-turn');
  return { i, name, dealer, score: (scoreEl?.textContent || '').trim(), neg: !!scoreEl?.classList.contains('is-neg'), count: Number.isFinite(count) ? count : 13, turn };
}

function mjEnsureHud(v) {
  if ($('#cgMjHud', v)) return;
  const hud = document.createElement('div');
  hud.id = 'cgMjHud';
  hud.innerHTML = `<button type="button" class="cg-mj-back" aria-label="返回">${BACK_ICO}</button><div class="cg-mj-info"></div>`
    + '<div class="cg-mj-tr"><button type="button" class="cg-mj-pill" data-cg-mj="trustee">托管</button></div>';
  v.appendChild(hud);
  hud.querySelector('.cg-mj-back').addEventListener('click', () => $('#mgBackBtn')?.click());
  hud.querySelector('[data-cg-mj="trustee"]').addEventListener('click', () => $('#mgTrusteeBtn')?.click());
}

function mjSyncInfo(v) {
  const el = $('#cgMjHud .cg-mj-info', v);
  if (!el) return;
  const sub = ($('#mgSub', v)?.textContent || '').trim();
  const m = /^(.*?)\s*·\s*底分\s*(\d+)/.exec(sub);
  const wall = ($('#mjWallCount', v)?.textContent || '').replace(/\D/g, '');
  // 日麻 has no 底分 (points game): show only what exists instead of a placeholder dash
  const html = `${esc(m ? m[1] : (sub || '麻将'))}${m ? `<i></i>底分 <b>${esc(m[2])}</b>` : ''}<i></i>余 <b>${esc(wall || '—')}</b> 张`;
  if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
}

function mjEnsureScene(v) {
  let sc = $('#cgMjScene', v);
  if (sc) return sc;
  sc = document.createElement('div');
  sc.id = 'cgMjScene';
  sc.innerHTML = '<div class="plane"><div class="frame"></div><div class="felt"><div class="wm">茶馆</div></div><div class="cg-mj-tbl"></div>'
    + '<div class="compass"><div class="d" data-p="e">东</div><div class="d" data-p="s">南</div><div class="d" data-p="w">西</div><div class="d" data-p="n">北</div><div class="ctr">--</div></div></div>';
  const bg = $('.mj-room-bg', v);
  if (bg) bg.after(sc); else v.appendChild(sc);
  return sc;
}

function mjSyncScene(v, infos) {
  const sc = mjEnsureScene(v);
  const tbl = $('.cg-mj-tbl', sc);
  const two = v.classList.contains('mj-2p'); // 二人麻将: the only opponent sits across
  const sides = [0, 1, 2, 3].map((i) => {
    const info = infos[i];
    if (!info) return null;
    const row = v.querySelector(`.mj-river-row[data-river-seat="${i}"]`);
    const tiles = row ? [...row.querySelectorAll('.mj-discard-tile')].map((t) => ({ f: t.querySelector('.mj-face')?.outerHTML || '', last: t.classList.contains('is-last-out') })) : [];
    return { i, count: i === 0 ? 0 : Math.min(info.count, 14), tiles };
  });
  const sig = JSON.stringify(sides.map((s) => s && [s.count, s.tiles.map((t) => [t.last, t.f.length, t.f.slice(0, 160)])]));
  if (tbl.dataset.sig !== sig) {
    tbl.dataset.sig = sig;
    tbl.innerHTML = sides.filter(Boolean).map((s) => {
      const crowded = s.tiles.length > 15 ? ' crowded' : '';
      const disc = `<div class="disc${crowded}">${s.tiles.map((t) => `<div class="dt${t.last ? ' last' : ''}">${t.f}</div>`).join('')}</div>`;
      const backs = s.count ? `<div class="backs" style="margin-left:${(-s.count * 21) / 2}px">${'<div class="bk"></div>'.repeat(s.count)}</div>` : '';
      return `<div class="side" style="transform:rotate(${SEAT_ROT[two && s.i === 1 ? 2 : s.i]}deg)">${disc}${backs}</div>`;
    }).join('');
  }
  // compass: active wind + countdown (cheap, every tick)
  const active = v.querySelector('.mj-compass .mj-wind.is-active')?.getAttribute('data-wind') || 'e';
  sc.querySelectorAll('.compass .d').forEach((d) => d.classList.toggle('on', d.dataset.p === active));
  const ctr = $('.compass .ctr', sc);
  const cd = ($('#mjCountdown', v)?.textContent || '').trim() || '--';
  if (ctr && ctr.textContent !== cd) ctr.textContent = cd;
  sc.dataset.active = active;
  return cd;
}

function mjSyncSigns(v, infos) {
  const dealerSeat = infos.findIndex((x) => x && x.dealer);
  const winds = ['e', 's', 'w', 'n'];
  for (const info of infos) {
    if (!info) continue;
    if (info.i === 0) { mjSyncMePlate(v, info, dealerSeat); continue; }
    const wind = WIND_CH[winds[(info.i - Math.max(dealerSeat, 0) + 4) % 4]];
    let el = $(`#cgMjSign${info.i}`, v);
    if (!el) { el = document.createElement('div'); el.id = `cgMjSign${info.i}`; el.className = `cg-sign cg-mj-sign s${info.i}`; v.appendChild(el); }
    const sig = [info.name, info.score, info.neg, info.turn, wind].join('|');
    if (el.dataset.sig === sig) continue;
    el.dataset.sig = sig;
    el.classList.toggle('turn', info.turn);
    el.innerHTML = `<span class="wd">${wind}</span><div class="nm">${esc(info.name)}</div><div class="sc${info.neg ? ' neg' : ''}">${esc(info.score)}</div>`;
  }
}

function mjSyncMePlate(v, info, dealerSeat) {
  let el = $('#cgMjMe', v);
  if (!el) { el = document.createElement('div'); el.id = 'cgMjMe'; el.className = 'cg-me-plate cg-mj-me'; v.appendChild(el); }
  const coin = ($('#mjGold', v)?.textContent || '').trim();
  const sig = [info.name, info.score, info.dealer, coin].join('|');
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  el.innerHTML = '<img class="avt" src="./public/assets/chaguan-v2/avatar-1.webp" alt="" />'
    + `<div><div class="nm">${esc(info.name)}${info.dealer ? ' <em class="zh">庄</em>' : ''}</div><div class="cn"><i class="coin"></i>${esc(info.score)}</div></div>`;
}

function mjSyncActions(v, cd) {
  const row = $('#mgActions', v);
  if (!row) return;
  const has = !!row.querySelector('[data-mj-act="pass"], [data-mj-act="discard"], [data-mj-act="hu"], [data-mj-act="hu-self"]');
  let clock = row.querySelector('.cg-mj-clock');
  if (!has || row.hidden) { clock?.remove(); return; }
  if (!clock) {
    clock = document.createElement('div');
    clock.className = 'cg-mj-clock';
    clock.innerHTML = `${CLOCK_SVG}<div class="t">--</div>`;
    row.prepend(clock);
  }
  const t = clock.querySelector('.t');
  if (t.textContent !== cd) t.textContent = cd;
}

function tickMahjong() {
  const v = mjView();
  const was = document.documentElement.classList.contains('cg-mj-v2');
  document.documentElement.classList.toggle('cg-mj-v2', !!v);
  if (!v) { clearMahjongJJ(); return; }
  if (!was) { try { fitAllHands(document); } catch (_) { /* layout retries on next render */ } }
  const hand = $('#mgHand', v);
  if (hand && was && hand.scrollWidth > hand.clientWidth + 1) { try { fitAllHands(document); } catch (_) { /* next tick */ } }
  // 2026-12-04 · Ed: 麻将用 JJ 推倒胡样式 (mahjong-jj.js); ?mjskin=cg keeps the 茶馆 v2 table below
  if (jjSkinEnabled()) { tickMahjongJJ(v); return; }
  clearMahjongJJ();
  mjEnsureHud(v);
  mjSyncInfo(v);
  const infos = [0, 1, 2, 3].map((i) => mjSeatInfo(v, i));
  const cd = mjSyncScene(v, infos);
  mjSyncSigns(v, infos);
  mjSyncActions(v, cd);
}
