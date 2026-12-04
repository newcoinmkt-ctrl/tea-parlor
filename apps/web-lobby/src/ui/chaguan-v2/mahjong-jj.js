/**
 * 麻将 · JJ 牌桌皮肤 (2026-12-04, Ed 给的 JJ 风格推倒胡参考图：对局 + 胡牌结算).
 * Skin only: everything is read from the live mahjong DOM (games/mahjong/ui.js owns state) and the
 * tp:mj-settle hook. Buttons proxy the legacy controls (#mgBackBtn, #mgTrusteeBtn, #mgResultAgain …).
 *  - 紫蓝星空舞台 + 金色凤凰饰 + 弧形金边侧栏 (CSS/SVG drawn here, no JJ brand assets)
 *  - 透视梯形桌面，三面绿色牌墙 = 对手手牌背；结算时翻开成明牌
 *  - 方形冰蓝头像框：上 ×N（本场胡牌次数），下蓝色分数条
 *  - 八角罗盘：四家风位 · 倒计时 · 余牌
 *  - 胡牌结算：橙色正分条 / 蓝色负分条 + 红色「胡」字，桌面不被弹窗盖住；再来一局 / 回大厅
 * Off-switch: ?mjskin=cg (back to the 茶馆 v2 mahjong table).
 */
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAGE_W = 896;
const STAGE_H = 414;
const AVATARS = ['avatar-1', 'avatar-4', 'avatar-2', 'avatar-5'];
const WIND_CH = { e: '东', s: '南', w: '西', n: '北' };
const PHRASES = ['快点吧，我等到花儿都谢了', '你的牌打得太好了', '合作愉快，下把再战', '不要吵了，专心玩牌'];

export function jjSkinEnabled() {
  try {
    const q = new URLSearchParams(location.search).get('mjskin');
    if (q) { try { localStorage.setItem('cg-mjskin', q); } catch (_) { /* ignore */ } return q !== 'cg'; }
    return (localStorage.getItem('cg-mjskin') || 'jj') !== 'cg';
  } catch (_) { return true; }
}

/* ---------- static art ---------- */
const PHOENIX = `<svg class="jj-phoenix" viewBox="0 0 240 92" aria-hidden="true"><defs>
<linearGradient id="jjG1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4C4"/><stop offset=".45" stop-color="#F3C653"/><stop offset="1" stop-color="#A8701B"/></linearGradient>
<linearGradient id="jjG2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9FE6FF"/><stop offset="1" stop-color="#2E66E8"/></linearGradient>
<radialGradient id="jjG3" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#E6F6FF"/><stop offset=".55" stop-color="#5DB4FF"/><stop offset="1" stop-color="#1F3FB8"/></radialGradient></defs>
<path d="M120 70 C96 52 64 40 18 40 C44 30 70 26 96 34 C70 18 48 14 30 4 C62 4 92 14 112 36 Z" fill="url(#jjG1)" stroke="#7A4B0E" stroke-width="1.2"/>
<path d="M120 70 C144 52 176 40 222 40 C196 30 170 26 144 34 C170 18 192 14 210 4 C178 4 148 14 128 36 Z" fill="url(#jjG1)" stroke="#7A4B0E" stroke-width="1.2"/>
<path d="M60 44 C78 46 98 52 112 62 M180 44 C162 46 142 52 128 62" stroke="#FFF6D0" stroke-width="1.4" fill="none" opacity=".8"/>
<path d="M96 66 L120 88 L144 66 L132 60 L120 74 L108 60 Z" fill="url(#jjG1)" stroke="#7A4B0E" stroke-width="1.2"/>
<circle cx="120" cy="44" r="22" fill="url(#jjG1)" stroke="#7A4B0E" stroke-width="1.4"/>
<circle cx="120" cy="44" r="16" fill="url(#jjG3)"/>
<path d="M112 38 C116 30 128 30 130 40 C131 48 122 52 116 48 C122 48 126 44 124 40 C122 36 116 36 112 38 Z" fill="#fff" opacity=".9"/>
<path d="M100 22 L120 4 L140 22" fill="none" stroke="url(#jjG1)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M86 52 C70 62 50 66 34 64 M154 52 C170 62 190 66 206 64" stroke="url(#jjG2)" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/></svg>`;

const RAILS = `<svg class="jj-rails" viewBox="0 0 896 414" preserveAspectRatio="none" aria-hidden="true"><defs>
<linearGradient id="jjRg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".5" stop-color="#E2A93E"/><stop offset="1" stop-color="#9A6516"/></linearGradient>
<linearGradient id="jjRf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5D8DF0" stop-opacity=".55"/><stop offset="1" stop-color="#2B3FA8" stop-opacity=".15"/></linearGradient>
<linearGradient id="jjRf2" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#5D8DF0" stop-opacity=".55"/><stop offset="1" stop-color="#2B3FA8" stop-opacity=".15"/></linearGradient></defs>
<path d="M0 70 C96 64 170 70 208 86 L222 92 C150 120 112 200 98 414 L0 414 Z" fill="url(#jjRf)"/>
<path d="M0 70 C96 64 170 70 208 86 L222 92 C150 120 112 200 98 414" fill="none" stroke="url(#jjRg)" stroke-width="3"/>
<path d="M0 98 C60 100 112 112 150 130 C118 180 100 270 90 414" fill="none" stroke="#9CC6FF" stroke-opacity=".45" stroke-width="1.5"/>
<path d="M896 70 C800 64 726 70 688 86 L674 92 C746 120 784 200 798 414 L896 414 Z" fill="url(#jjRf2)"/>
<path d="M896 70 C800 64 726 70 688 86 L674 92 C746 120 784 200 798 414" fill="none" stroke="url(#jjRg)" stroke-width="3"/>
<path d="M896 98 C836 100 784 112 746 130 C778 180 796 270 806 414" fill="none" stroke="#9CC6FF" stroke-opacity=".45" stroke-width="1.5"/>
<path d="M214 60 L300 56 M682 60 L596 56" stroke="url(#jjRg)" stroke-width="2.4"/></svg>`;

const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="3" fill="#fff"/><path d="M6 7.5c2 0 4 .4 5.4 1.4v8.4C10 16.3 8 16 6 16zM18 7.5c-2 0-4 .4-5.4 1.4v8.4C14 16.3 16 16 18 16z" fill="#3D6BE0"/></svg>';
const CHAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4C7 4 3.5 7.2 3.5 11c0 2.1 1.1 4 2.9 5.3L5.6 20l4-2.1c.8.2 1.6.3 2.4.3 5 0 8.5-3.2 8.5-7S17 4 12 4z" fill="#fff"/><circle cx="8.3" cy="11" r="1.3" fill="#3D6BE0"/><circle cx="12" cy="11" r="1.3" fill="#3D6BE0"/><circle cx="15.7" cy="11" r="1.3" fill="#3D6BE0"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const HORSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 18c0-4 1-6 3-8L5 7l3-1 2-4 2 3c3 1 5 4 5 8v5z" fill="#FFD766" stroke="#8A5A10" stroke-width="1.2" stroke-linejoin="round"/><circle cx="10.5" cy="7.5" r="1" fill="#5A3A08"/></svg>';
const CREST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 4 5-1-2 5 3 4-5 1-1 5-3-3-3 3-1-5-5-1 3-4-2-5 5 1z" fill="#F5D06A" stroke="#8A5A10" stroke-width="1"/><circle cx="12" cy="11" r="3.4" fill="#3D6BE0" stroke="#fff" stroke-width="1"/></svg>';

/* ---------- state ---------- */
let settle = null; // last tp:mj-settle detail (with revealed hands)
let settleId = '';
const huCount = [0, 0, 0, 0];
let wallMax = 0;
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('tp:mj-settle', (e) => {
    const d = e.detail || {};
    const id = JSON.stringify([d.deltas, d.huOrder, d.winner]);
    if (id !== settleId) {
      settleId = id;
      const hu = (d.huOrder && d.huOrder.length) ? d.huOrder : (d.winner >= 0 ? [d.winner] : []);
      for (const i of hu) if (i >= 0 && i < 4) huCount[i] += 1;
    }
    settle = d;
  });
  window.addEventListener('tp:mj-settle-hide', () => { settle = null; settleId = ''; });
  const mv = document.getElementById('multiGameView');
  if (mv) new MutationObserver(() => { if (mv.hidden) { huCount.fill(0); settle = null; settleId = ''; wallMax = 0; } }).observe(mv, { attributes: true, attributeFilter: ['hidden'] });
}

/* ---------- build ---------- */
function ensureScene(v) {
  let sc = $('#cgJjScene', v);
  if (sc) return sc;
  sc = document.createElement('div');
  sc.id = 'cgJjScene';
  sc.innerHTML = `<div class="jj-bg"><i class="jj-stands"></i><i class="jj-beams"></i><i class="jj-stars"></i></div>
<div class="jj-stage">
  ${RAILS}${PHOENIX}
  <div class="jj-persp"><div class="jj-plane"><div class="jj-felt"><i class="jj-line"></i><i class="jj-arc"></i><div class="jj-wm"></div></div><div class="jj-walls"></div><div class="jj-rivers"></div></div></div>
  <div class="jj-compass"><div class="jj-oct"></div><span class="w" data-side="2"></span><span class="w" data-side="1"></span><span class="w" data-side="3"></span><span class="w" data-side="0"></span><div class="jj-cd">--</div><div class="jj-left"></div></div>
  <div class="jj-seats"></div>
  <div class="jj-settle" hidden></div>
</div>
<div class="jj-hud">
  <button type="button" class="jj-back" aria-label="返回">${BACK}</button>
  <div class="jj-prog"><div class="bar"><i></i><span class="tx"></span><em class="tag"></em></div><div class="copy"><span class="crest">${CREST}</span><span class="ct"></span></div></div>
  <div class="jj-tr"><button type="button" class="jj-trustee">托管</button><button type="button" class="jj-book" aria-label="规则">${BOOK}</button></div>
  <button type="button" class="jj-chat" aria-label="聊天">${CHAT}</button>
  <div class="jj-chat-pop" hidden>${PHRASES.map((t) => `<button type="button" data-say="${esc(t)}">${esc(t)}</button>`).join('')}</div>
  <div class="jj-toast" hidden></div>
  <div class="jj-acts" hidden><button type="button" class="jj-btn jj-again" data-jj="again">再来一局</button><button type="button" class="jj-btn jj-lobby" data-jj="lobby">回大厅</button></div>
</div>`;
  const bg = $('.mj-room-bg', v);
  if (bg) bg.after(sc); else v.prepend(sc);
  const hud = $('.jj-hud', sc);
  // hud must sit above the hand/actions layer; move it to the view root
  v.appendChild(hud);
  hud.id = 'cgJjHud';
  hud.querySelector('.jj-back').addEventListener('click', () => $('#mgBackBtn')?.click());
  hud.querySelector('.jj-trustee').addEventListener('click', () => $('#mgTrusteeBtn')?.click());
  const toast = (t) => {
    const el = hud.querySelector('.jj-toast');
    el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
  };
  hud.querySelector('.jj-book').addEventListener('click', () => {
    $('#mjJjRulesBtn')?.click();
    toast(($('#mgStatus')?.textContent || '').trim() || '点选手牌，再点「打出」确认');
  });
  const pop = hud.querySelector('.jj-chat-pop');
  hud.querySelector('.jj-chat').addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; });
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]');
    if (!b) return;
    pop.hidden = true;
    toast(`我：${b.dataset.say}`);
  });
  v.addEventListener('click', (e) => { if (!e.target.closest('.jj-chat-pop, .jj-chat')) pop.hidden = true; });
  hud.querySelector('[data-jj="again"]').addEventListener('click', () => { ($('#mgResultAgain') || $('#mgAgainBtn'))?.click(); });
  hud.querySelector('[data-jj="lobby"]').addEventListener('click', () => { ($('#mgResultLobby') || $('#mgLobbyBtn'))?.click(); });
  return sc;
}

function fit(v, sc) {
  const w = v.clientWidth || innerWidth;
  const h = v.clientHeight || innerHeight;
  const k = Math.min(w / STAGE_W, h / STAGE_H);
  const key = `${w}x${h}`;
  if (sc.dataset.fit === key) return;
  sc.dataset.fit = key;
  v.style.setProperty('--jj-k', String(k));
}

function seatInfo(v, i) {
  const seat = v.querySelector(`.mg-seat-${i}`);
  if (!seat || seat.hidden) return null;
  const meta = $(`#mgMeta${i}`, v);
  const name = (meta?.querySelector('strong')?.getAttribute('title') || seat.querySelector('.char-figure')?.alt || `玩家${i}`).replace('（我）', '');
  const dealer = !!meta?.querySelector('.mj-dealer-tag');
  const scoreEl = seat.querySelector('.mj-jj-score');
  const count = parseInt((meta?.querySelector('.mg-meta-count')?.textContent || '').replace(/\D/g, ''), 10);
  const turn = !!meta?.querySelector('.mg-meta-turn') || seat.classList.contains('is-turn');
  return { i, name, dealer, score: (scoreEl?.textContent || '').trim(), count: Number.isFinite(count) ? count : 13, turn };
}

/** board side (0 bottom · 1 left · 2 top · 3 right) of a seat. Play runs seat 0 → 1 → 2 → 3 and 吃 comes
 *  from seat 3 (上家), so 下家 seat 1 sits on the right and 上家 seat 3 on the left; 二人麻将: opponent on top. */
const SIDE4 = [0, 3, 2, 1];
const sideOf = (two, i) => (two ? (i === 0 ? 0 : 2) : SIDE4[i]);
const seatOfSide = (two, side) => (two ? (side === 0 ? 0 : side === 2 ? 1 : -1) : SIDE4.indexOf(side));

function tileRow(n, cls) { return `<i class="${cls}"></i>`.repeat(Math.max(0, n)); }

function syncBoard(v, sc, infos, two, revealed) {
  const walls = $('.jj-walls', sc);
  const parts = [];
  for (const info of infos) {
    if (!info || info.i === 0) continue;
    const side = sideOf(two, info.i);
    if (revealed) {
      const faces = (settle?.hands?.[info.i] || []);
      const melds = (settle?.melds?.[info.i] || []);
      const meldHtml = melds.map((m) => `<span class="mg">${`<b class="ft">${m.face}</b>`.repeat(m.n || 3)}</span>`).join('');
      parts.push(`<div class="wall s${side} open">${meldHtml}${faces.map((f) => `<b class="ft">${f}</b>`).join('')}</div>`);
    } else {
      const r = side === 2 ? '' : ' r';
      const melds = [...v.querySelectorAll(`#mgMeta${info.i} .mg-meta-melds > i`)]
        .map((m) => `<span class="mg">${`<b class="ft${r}">${m.innerHTML}</b>`.repeat(Number(m.dataset.n) || 3)}</span>`).join('');
      parts.push(`<div class="wall s${side}">${melds}${tileRow(Math.min(info.count, 18), 'bk')}</div>`);
    }
  }
  const wsig = parts.join('');
  if (walls.dataset.sig !== wsig) { walls.dataset.sig = wsig; walls.innerHTML = wsig; }

  const rivers = $('.jj-rivers', sc);
  const rparts = [];
  for (const info of infos) {
    if (!info) continue;
    const row = v.querySelector(`.mj-river-row[data-river-seat="${info.i}"]`);
    let tiles = row ? [...row.querySelectorAll('.mj-discard-tile')].map((t) => ({ h: t.querySelector('.mj-face')?.outerHTML || '', last: t.classList.contains('is-last-out') })) : [];
    if (!row) { // 日麻 river (rk-kawa-seat · tile images)
      const kawa = v.querySelector(`.rk-kawa-seat[data-seat="${info.i}"]`);
      tiles = kawa ? [...kawa.querySelectorAll('img, .rk-tile-back')].map((t) => ({ h: t.tagName === 'IMG' ? `<img class="rk" src="${esc(t.getAttribute('src'))}" alt="">` : '', last: false, rd: t.classList.contains('is-riichi-discard') })) : [];
    }
    if (!tiles.length) continue;
    const side = sideOf(two, info.i);
    const crowded = tiles.length > 18 ? ' crowded' : '';
    rparts.push(`<div class="river s${side}${crowded}">${tiles.map((t) => `<b class="dt${t.last ? ' last' : ''}${t.rd ? ' rd' : ''}">${t.h}</b>`).join('')}</div>`);
  }
  const rsig = rparts.join('');
  if (rivers.dataset.sig !== rsig) { rivers.dataset.sig = rsig; rivers.innerHTML = rsig; }
}

function syncCompass(v, sc, infos, two) {
  const dealer = Math.max(0, infos.findIndex((x) => x && x.dealer));
  const winds = ['e', 's', 'w', 'n'];
  const n = infos.filter(Boolean).length || 4;
  const active = v.querySelector('.mj-compass .mj-wind.is-active')?.getAttribute('data-wind') || '';
  sc.querySelectorAll('.jj-compass .w').forEach((el) => {
    const side = Number(el.dataset.side);
    const seat = seatOfSide(two, side);
    const w = seat >= 0 && infos[seat] ? winds[(seat - dealer + n) % n] : '';
    const ch = w ? WIND_CH[w] : '';
    if (el.textContent !== ch) el.textContent = ch;
    el.classList.toggle('on', !!w && w === active);
  });
  const cd = ($('#mjCountdown', v)?.textContent || '').trim() || '--';
  const cdEl = $('.jj-cd', sc);
  const cdTxt = cd.padStart(2, '0');
  if (cdEl.textContent !== cdTxt) cdEl.textContent = cdTxt;
  const left = ($('#mjWallCount', v)?.textContent || '').replace(/\D/g, '');
  const lEl = $('.jj-left', sc);
  const lTxt = left ? `余 ${left}` : '';
  if (lEl.textContent !== lTxt) lEl.textContent = lTxt;
  return left;
}

function avatarHTML(i, name) {
  if (i === 0 && document.documentElement.getAttribute('data-cg-avatar') === 'tg') {
    let url = '';
    try { url = window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url || ''; } catch (_) { url = ''; }
    if (url) return `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
    return `<span class="ini">${esc((name || '茶').trim().charAt(0) || '茶')}</span>`;
  }
  return `<img src="./public/assets/chaguan-v2/${AVATARS[i] || 'avatar-1'}.webp" alt="">`;
}

function syncSeats(v, sc, infos, two) {
  const box = $('.jj-seats', sc);
  const html = infos.filter(Boolean).map((info) => {
    const side = sideOf(two, info.i);
    return `<div class="seat p${side}${info.turn ? ' turn' : ''}" title="${esc(info.name)}">`
      + `<div class="hx">${HORSE}<b>x${huCount[info.i] || 0}</b></div>`
      + `<div class="fr">${avatarHTML(info.i, info.name)}${info.dealer ? '<em class="zh">庄</em>' : ''}</div>`
      + `<div class="sc">${esc(info.score || '—')}</div><div class="nm">${esc(info.name)}</div></div>`;
  }).join('');
  if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html; }
}

function syncHud(v, left) {
  const hud = $('#cgJjHud', v);
  if (!hud) return;
  const sub = ($('#mgSub', v)?.textContent || '').trim();
  const m = /^(.*?)\s*·\s*底分\s*(\d+)/.exec(sub);
  const mode = (m ? m[1] : sub.split('·')[0] || '麻将').trim();
  const n = Number(left) || 0;
  if (n > wallMax) wallMax = n;
  const total = wallMax || n || 1;
  const pct = Math.max(0, Math.min(100, Math.round((n / total) * 100)));
  const tx = left ? `牌墙 ${n}/${total}` : '牌墙 —';
  const tag = m ? m[2] : '';
  const copy = `${mode}${m ? ` · 底分 ${m[2]}` : ''}`;
  const sig = [tx, tag, copy, pct].join('|');
  if (hud.dataset.sig !== sig) {
    hud.dataset.sig = sig;
    hud.querySelector('.jj-prog .bar i').style.width = `${pct}%`;
    hud.querySelector('.jj-prog .tx').textContent = tx;
    const t = hud.querySelector('.jj-prog .tag');
    t.textContent = tag; t.hidden = !tag; t.title = '底分';
    hud.querySelector('.jj-prog .ct').textContent = copy;
  }
  const wm = $('#cgJjScene .jj-wm', v);
  const wmTxt = v.classList.contains('riichi-active') ? '立直麻将' : /推倒胡|四人麻将/.test(mode) ? '推倒胡' : (mode || '茶馆');
  if (wm && wm.textContent !== wmTxt) wm.textContent = wmTxt;
  const tr = $('#mgTrusteeBtn');
  const on = !!tr && (tr.classList.contains('is-on') || tr.classList.contains('active') || tr.getAttribute('aria-pressed') === 'true' || /取消/.test(tr.textContent || ''));
  const tb = hud.querySelector('.jj-trustee');
  tb.classList.toggle('on', on);
  const tt = on ? '取消托管' : '托管';
  if (tb.textContent !== tt) tb.textContent = tt;
}

function syncSettle(v, sc, infos, two, on) {
  const layer = $('.jj-settle', sc);
  const acts = $('#cgJjHud .jj-acts', v);
  document.documentElement.classList.toggle('cg-mj-jj-settle', on);
  if (!on) {
    if (!layer.hidden) { layer.hidden = true; layer.innerHTML = ''; layer.dataset.sig = ''; }
    if (acts && !acts.hidden) acts.hidden = true;
    return;
  }
  const d = settle || {};
  const deltas = d.deltas || [];
  const hu = new Set((d.huOrder && d.huOrder.length) ? d.huOrder : (d.winner >= 0 ? [d.winner] : []));
  const draw = !hu.size;
  const html = infos.filter(Boolean).map((info) => {
    const side = sideOf(two, info.i);
    const dv = Number(deltas[info.i] || 0);
    const txt = `${dv > 0 ? '+' : ''}${dv}`;
    const stamp = hu.has(info.i) ? `<span class="hu h${side}">胡</span>` : '';
    return `<div class="band b${side} ${dv > 0 ? 'pos' : 'neg'}"><span class="v">${esc(txt)}</span></div>${stamp}`;
  }).join('') + (draw ? '<div class="liuju">流局</div>' : '');
  if (layer.dataset.sig !== html) { layer.dataset.sig = html; layer.innerHTML = html; }
  layer.hidden = false;
  if (acts && acts.hidden) acts.hidden = false;
}

export function tickMahjongJJ(v) {
  listen();
  const root = document.documentElement;
  root.classList.add('cg-mj-jj');
  const sc = ensureScene(v);
  fit(v, sc);
  const two = v.classList.contains('mj-2p');
  const infos = [0, 1, 2, 3].map((i) => seatInfo(v, i));
  const huLayer = document.getElementById('mjHuSettle');
  const settling = !!huLayer && !huLayer.hidden && !!settle;
  sc.classList.toggle('is-settle', settling);
  syncBoard(v, sc, infos, two, settling);
  const left = syncCompass(v, sc, infos, two);
  syncSeats(v, sc, infos, two);
  syncHud(v, left);
  syncSettle(v, sc, infos, two, settling);
}

export function clearMahjongJJ() {
  const root = document.documentElement;
  root.classList.remove('cg-mj-jj', 'cg-mj-jj-settle');
}
