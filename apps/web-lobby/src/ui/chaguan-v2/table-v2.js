/**
 * 茶馆 v2 · table skin helpers (2026-11-29 designs). Reads the live DOM only — never owns game logic.
 *  - 斗地主出牌: 木牌名牌 for both opponents (role pill · name · 剩余张数), 底分/倍数 chip text, 记牌器 zero dim, 聊天 quick phrases
 *  - 麻将: see mountMahjong() below (立绘 + 木牌名牌 per seat, 5-column river)
 */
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
  el.innerHTML = `<img class="avt" src="./public/assets/chaguan-v2/avatar-1.webp" alt="" />`
    + `<div><div class="nm">${tag}${esc(name)}</div><div class="cn"><i class="coin"></i>${esc(coin)}</div></div>`;
}

function syncDipai(view) {
  const src = $('#bottomCards', view);
  if (!src) return;
  const cards = [...src.querySelectorAll('.mini-card')].map((c) => ({
    r: c.querySelector('.pc-rank')?.textContent || '', s: c.querySelector('.pc-suit')?.textContent || '', red: c.classList.contains('red-card'),
  }));
  const sig = JSON.stringify(cards);
  let el = $('#cgDipai', view);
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
  syncSign(view.querySelector('.left-slot'), 1);
  syncSign(view.querySelector('.right-slot'), 2);
  syncChips();
  syncMePlate(view);
  syncDipai(view);
}

export function mountTableV2() {
  const tick = () => {
    if (!isV2() || !isLand()) return;
    try { tickDdz(); } catch (_) { /* cosmetic only */ }
    try { tickMahjong(); } catch (_) { /* cosmetic only */ }
  };
  setInterval(tick, 300);
  tick();
}

/* ---------------- 麻将 (filled in by the mahjong commit) ---------------- */
function tickMahjong() {}
