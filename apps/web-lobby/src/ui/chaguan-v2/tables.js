/**
 * chaguan-ui v2 — table decorations.
 *  - DDZ settlement: full v2 overlay (ribbon, 3D ±score, seat chibis, remaining cards, detail box)
 *    fed by app.js `tp:ddz-settle` snapshot (read-only). Buttons proxy the legacy
 *    #ddzResultAgain / #ddzResultLobby / #ddzResultInvite so rematch / lobby / invite stay app-owned.
 *  - Table class hooks so CSS can paint v2 backgrounds per game.
 * The landscape 844×390 design stage is letterboxed by scale (never rotated).
 */
import { cardFromText } from './cards.js';

const STAGE_W = 844;
const STAGE_H = 390;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => {
  const v = Number(n) || 0;
  return (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US');
};

let opts = { asset: './public/assets/chaguan-v2/', avatarHTML: () => '', readProfile: () => ({}) };

function fitStage(layer) {
  const stage = layer.querySelector('.cg-stage');
  if (!stage) return;
  const vw = layer.clientWidth || window.innerWidth;
  const vh = layer.clientHeight || window.innerHeight;
  const k = Math.min(vw / STAGE_W, vh / STAGE_H);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}

const RIBBON = `<svg viewBox="0 0 360 70" aria-hidden="true"><defs><linearGradient id="cgRg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9078"/><stop offset=".55" stop-color="#E65A43"/><stop offset="1" stop-color="#C73A27"/></linearGradient>
<linearGradient id="cgRt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8321F"/><stop offset="1" stop-color="#8A2216"/></linearGradient></defs>
<path d="M0 14h46v46H0l16-23z" fill="url(#cgRt)"/><path d="M360 14h-46v46h46l-16-23z" fill="url(#cgRt)"/>
<path d="M36 4h288v52H36z" fill="url(#cgRg)" stroke="#FFE9A8" stroke-width="3"/>
<path d="M36 56l12 10V56zM324 56l-12 10V56z" fill="#6E1A10"/><path d="M44 9h272" stroke="rgba(255,255,255,.5)" stroke-width="2"/></svg>`;
const RIBBON_LOSE = RIBBON.replace(/#FF9078/g, '#8AA6F2').replace(/#E65A43/g, '#5272D6').replace(/#C73A27/g, '#3B58B8').replace(/#B8321F/g, '#2E4699').replace(/#8A2216/g, '#1E2E6E').replace(/#6E1A10/g, '#16224F').replace(/cgRg/g, 'cgRgL').replace(/cgRt/g, 'cgRtL');
const CROWN = '<svg class="cg-crown" viewBox="0 0 24 20" aria-hidden="true"><path d="M2 17l1.5-11 5 5L12 3l3.5 8 5-5L22 17z" fill="#FFE06A" stroke="#8A5A18" stroke-width="1.5" stroke-linejoin="round"/></svg>';

function big(score, left, top) {
  const t = fmt(score);
  return `<div class="cg-big ${score >= 0 ? 'win' : 'lose'}" data-t="${esc(t)}" style="left:${left}px;top:${top}px"><span>${esc(t)}</span></div>`;
}

function confetti() {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cols = ['#FFE06A', '#FF8A70', '#7CFFB8', '#8AA6F2', '#fff'];
  return Array.from({ length: 34 }, () => `<i class="cg-cf" style="left:${rnd() * 844}px;top:${rnd() * 250 + 10}px;background:${cols[Math.floor(rnd() * 5)]};transform:rotate(${rnd() * 180}deg)"></i>`).join('');
}

/** Build the v2 DDZ settlement stage from a read-only snapshot. Exported for tests. */
export function ddzSettleStageHTML(snap, { asset = opts.asset, avatarHTML = opts.avatarHTML, coins = '' } = {}) {
  const me = Number.isInteger(snap.me) ? snap.me : 0;
  const others = [0, 1, 2].filter((i) => i !== me);
  const [mid, right] = others; // design: me left, next seat centre, last seat right
  const isLd = (i) => snap.landlord === i;
  const won = (i) => (snap.landlordWin ? isLd(i) : !isLd(i));
  const role = (i) => (isLd(i) ? '地主' : '农民');
  const meWon = (snap.scores?.[me] || 0) > 0 || (snap.scores?.[me] === 0 && won(me));
  const title = snap.landlordWin ? '地主胜利' : '农民胜利';
  const chars = {
    [mid]: won(mid) ? 'char-waiter' : 'char-waiter-sad',
    [right]: won(right) ? 'char-teagirl' : 'char-teagirl-sad',
  };
  const meChar = meWon ? 'char-spirit-cheer' : 'char-spirit';
  const rem = (i, left, top) => {
    const cards = (snap.remain?.[i] || []).slice(0, 14);
    if (!cards.length) return '';
    return `<div class="cg-rem" style="left:${left}px;top:${top}px">${cards.map((c) => cardFromText(c.t, { w: 32 })).join('')}</div>`;
  };
  const who = (i, left, top) => `<div class="cg-who${isLd(i) ? ' dz' : ''}" style="left:${left}px;top:${top}px"><i></i>${esc(snap.names?.[i] || `玩家${i + 1}`)} · ${role(i)}</div>`;
  const bits = [];
  if (snap.bid) bits.push(`叫分 ${snap.bid}`);
  if (snap.bombCount) bits.push(`炸弹 ×${snap.bombCount}`);
  if (snap.spring) bits.push(snap.landlordWin ? '春天' : '反春');
  if (snap.doubleProduct > 1) bits.push(`加倍 ×${snap.doubleProduct}`);
  const myDelta = snap.scores?.[me] || 0;
  return `<div class="cg-stage cg-ddz-settle-stage${meWon ? ' is-win' : ' is-lose'}">
    <img class="cg-bg" src="${asset}bg-doudizhu.webp" alt="">
    <div class="cg-dim"></div>
    ${meWon ? `<div class="cg-confetti" aria-hidden="true">${confetti()}</div>` : ''}
    <button class="cg-ibtn cg-back" type="button" data-cg-settle="lobby" aria-label="回大厅"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="cg-ribbon${meWon ? '' : ' is-lose'}">${meWon ? RIBBON : RIBBON_LOSE}<div class="tx">${title}</div></div>
    <div class="cg-gshadow" style="left:252px;top:268px"></div>
    <img class="cg-char" src="${asset}${chars[mid]}.webp" style="left:268px;top:130px;height:146px" alt="">
    ${isLd(mid) ? CROWN.replace('class="cg-crown"', 'class="cg-crown" style="left:304px;top:118px"') : ''}
    ${who(mid, 254, 280)}
    ${big(snap.scores?.[mid] || 0, 312, 84)}
    ${rem(mid, 352, 196)}
    <div class="cg-gshadow" style="left:640px;top:268px"></div>
    <img class="cg-char" src="${asset}${chars[right]}.webp" style="left:654px;top:130px;height:150px" alt="">
    ${isLd(right) ? CROWN.replace('class="cg-crown"', 'class="cg-crown" style="left:690px;top:118px"') : ''}
    ${who(right, 648, 282)}
    ${big(snap.scores?.[right] || 0, 704, 62)}
    ${rem(right, 498, 236)}
    <div class="cg-gshadow" style="left:6px;top:322px;width:112px"></div>
    <img class="cg-char" src="${asset}${meChar}.webp" style="left:6px;top:156px;height:176px" alt="">
    ${isLd(me) ? CROWN.replace('class="cg-crown"', 'class="cg-crown" style="left:52px;top:142px"') : ''}
    ${big(myDelta, 92, 96)}
    <div class="cg-actions">
      <button class="cg-btn cg-btn-glass cg-btn-sm" type="button" data-cg-settle="invite">邀请好友</button>
      <button class="cg-btn cg-btn-gold cg-btn-lg" type="button" data-cg-settle="lobby">回大厅</button>
      <button class="cg-btn cg-btn-jade cg-btn-lg cg-btn-wide" type="button" data-cg-settle="again">再来一局</button>
    </div>
    <div class="cg-plate cg-me-plate"><div class="cg-avt">${avatarHTML(snap.names?.[me])}</div><div><div class="nm"><i class="cg-tg">${isLd(me) ? '地' : '农'}</i>${esc(snap.names?.[me] || '')}</div><div class="cn cg-num"><i class="cg-coin"></i>${esc(coins)}<span class="cg-delta${myDelta < 0 ? ' neg' : ''}">${esc(fmt(myDelta))}</span></div></div></div>
    <div class="cg-detail">底分 <b>${esc(snap.stake)}</b> × 倍数 <b>${esc(snap.multiplier)}</b>${bits.length ? `<br>${esc(bits.join(' · '))}` : ''}</div>
  </div>`;
}

function onDdzSettle(e) {
  const snap = e?.detail;
  if (!snap || document.documentElement.getAttribute('data-cg-ui') !== 'v2') return;
  let layer = document.getElementById('cgDdzSettle');
  if (!layer) {
    layer = document.createElement('section');
    layer.id = 'cgDdzSettle';
    layer.className = 'cg-stage-layer cg-settle-layer';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', '斗地主结算');
    document.body.appendChild(layer);
    layer.addEventListener('click', (ev) => {
      const b = ev.target instanceof Element ? ev.target.closest('[data-cg-settle]') : null;
      if (!b) return;
      ev.preventDefault();
      const act = b.getAttribute('data-cg-settle');
      const id = act === 'again' ? 'ddzResultAgain' : act === 'invite' ? 'ddzResultInvite' : 'ddzResultLobby';
      if (act !== 'invite') hideDdzSettle();
      document.getElementById(id)?.click();
    });
    window.addEventListener('resize', () => { if (!layer.hidden) fitStage(layer); });
  }
  const coins = opts.readProfile()?.coins || '';
  layer.innerHTML = ddzSettleStageHTML(snap, { coins });
  layer.hidden = false;
  document.documentElement.classList.add('cg-settle-on');
  fitStage(layer);
  requestAnimationFrame(() => fitStage(layer));
}

function hideDdzSettle() {
  const layer = document.getElementById('cgDdzSettle');
  if (layer) layer.hidden = true;
  document.documentElement.classList.remove('cg-settle-on');
}

export function decorateTables(o = {}) {
  opts = { ...opts, ...o };
  window.addEventListener('tp:ddz-settle', onDdzSettle);
  window.addEventListener('tp:ddz-settle-hide', hideDdzSettle);
  // If the table closes underneath us (back button / lobby nav), drop the overlay too.
  const tv = document.getElementById('tableView');
  if (tv) {
    new MutationObserver(() => { if (tv.hidden) hideDdzSettle(); }).observe(tv, { attributes: true, attributeFilter: ['hidden'] });
  }
  // late-arriving settle (module loaded after the event fired)
  try {
    const snap = window.__teaParlor?.ddzSettleSnapshot?.();
    if (snap) onDdzSettle({ detail: snap });
  } catch (_) { /* ignore */ }
}
