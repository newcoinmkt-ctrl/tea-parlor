/**
 * P0-07 · 统一结算页（斗地主 / 麻将 / 掼蛋），port of chaguan-ui/p0/settlement.js `renderSettlement(cfg)`.
 * Pure builders (`ddzSettleConfig`, `mjSettleConfig`, `gdSettleConfig`, `settlementStageHTML`) are exported for tests;
 * `mountSettlement()` wires `tp:{ddz,mj,gd}-settle` events → one 844×390 letterboxed layer (#cgSettle).
 * Buttons: 回大厅 (glass) · 换桌 (gold) · 再来一局 (jade) — all proxied to app-owned controls.
 */
const STAGE_W = 844;
const STAGE_H = 390;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (Number(n) || 0).toLocaleString('en-US');
export const fmtDelta = (n) => { const v = Number(n) || 0; return (v < 0 ? '-' : '+') + Math.abs(v).toLocaleString('en-US'); };
const CROWN = '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 17l1.5-11 5 5L12 3l3.5 8 5-5L22 17z" fill="#FFE06A" stroke="#8A5A18" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const RANKS = ['', '头游', '二游', '三游', '末游'];
const GD_RANK = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

/** @param {object} c renderSettlement config (design schema) + {asset, avatarHTML} */
function stageHeadHTML(c) {
  const win = c.mood === 'win';
  const R = win
    ? { a: '#FF9078', b: '#E65A43', c: '#C73A27', t1: '#B8321F', t2: '#8A2216', f: '#6E1A10', st: '#FFE9A8' }
    : { a: '#9DB0E0', b: '#6E84C4', c: '#4C5E96', t1: '#3B4A7E', t2: '#26325A', f: '#1C2646', st: '#C8D3EC' };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cols = ['#FFE06A', '#FF8A70', '#7CFFB8', '#8AA6F2', '#fff'];
  const confetti = win ? Array.from({ length: 32 }, () => `<i class="cgs-cf" style="left:${(rnd() * 844).toFixed(1)}px;top:${(rnd() * 230 + 8).toFixed(1)}px;background:${cols[Math.floor(rnd() * 5)]};transform:rotate(${(rnd() * 180).toFixed(0)}deg)"></i>`).join('') : '';
  return `  <img class="cgs-bg" src="${esc(c.bg)}" alt=""><div class="cgs-dim"></div><div class="cgs-confetti" aria-hidden="true">${confetti}</div>
  <button class="cg-ibtn cgs-back" type="button" data-cg-settle="lobby" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
  <div class="cgs-ribbon ${win ? 'win' : 'lose'}"><svg viewBox="0 0 360 70" aria-hidden="true"><defs><linearGradient id="cgsRg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${R.a}"/><stop offset=".55" stop-color="${R.b}"/><stop offset="1" stop-color="${R.c}"/></linearGradient><linearGradient id="cgsRt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${R.t1}"/><stop offset="1" stop-color="${R.t2}"/></linearGradient></defs>
   <path d="M0 14h46v46H0l16-23z" fill="url(#cgsRt)"/><path d="M360 14h-46v46h46l-16-23z" fill="url(#cgsRt)"/>
   <path d="M36 4h288v52H36z" fill="url(#cgsRg)" stroke="${R.st}" stroke-width="3"/><path d="M36 56l12 10V56zM324 56l-12 10V56z" fill="${R.f}"/><path d="M44 9h272" stroke="rgba(255,255,255,.5)" stroke-width="2"/></svg><div class="tx">${esc(c.title)}</div></div>
  ${c.sub ? `<div class="cgs-sub">${esc(c.sub)}</div>` : ''}`;
}

/** @param {object} c renderSettlement config (design schema) + {asset, avatarHTML} */
export function settlementStageHTML(c) {
  const win = c.mood === 'win';
  const rows = (c.rows || []).map((r) => `<div class="cgs-row${r.me ? ' me' : ''}${r.delta < 0 ? ' lose-row' : ''}" data-seat="${esc(r.seat ?? '')}">
    ${r.rank ? `<span class="cgs-rank r${r.rank}">${RANKS[r.rank]}</span>` : ''}
    <div class="cgs-avt">${r.avtHTML || `<img src="${esc(r.avt)}" alt="">`}</div>
    <div class="cgs-who"><div class="nm"><span class="tx">${esc(r.name)}</span>${(r.tags || []).map((t) => `<span class="cgs-tag ${esc(t.c || '')}">${t.crown ? CROWN : ''}${esc(t.t)}</span>`).join('')}</div>${r.ex ? `<div class="ex">${r.ex}</div>` : ''}</div>
    <div><div class="cgs-dl ${r.delta >= 0 ? 'w' : 'l'}">${fmtDelta(r.delta)}</div><div class="cgs-after">${esc(r.after || '')}</div></div></div>`).join('');
  return `<div class="cg-stage cgs-stage cgs-${esc(c.kind || 'ddz')}${win ? ' is-win' : ' is-lose'}">
  ${stageHeadHTML(c)}
  <div class="cgs-gshadow" style="left:0;top:326px;width:140px"></div>
  <img class="cgs-char" src="${esc(c.mascot)}" style="left:${c.mascotX || 4}px;top:${c.mascotTop || 132}px;height:${c.mascotH || 200}px" alt="">
  <div class="cgs-sheet${c.compact ? ' compact' : ''}">${rows}</div>
  ${c.foot ? `<div class="cgs-foot">${esc(c.foot)}</div>` : ''}
  <div class="cgs-panel${c.compact ? ' top108' : ''}">${c.panel || ''}</div>
  <div class="cgs-acts"><button class="cg-btn cg-btn-glass" type="button" data-cg-settle="lobby">回大厅</button><button class="cg-btn cg-btn-gold" type="button" data-cg-settle="change">换桌</button><button class="cg-btn cg-btn-jade" type="button" data-cg-settle="again">再来一局</button></div>
</div>`;
}

const li = (label, note, val, extra = '') => `<div class="cgs-li"${extra}><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span><b>${esc(val)}</b></div>`;

/** DDZ snapshot (app.js ddzSettleSnapshot, incl. settleV2) → design config */
export function ddzSettleConfig(snap, { asset = '', avatarHTML = null, myCoins = null } = {}) {
  const me = Number.isInteger(snap.me) ? snap.me : 0;
  const v2 = snap.settleV2 || null;
  const L = Number.isInteger(v2?.landlordIndex) ? v2.landlordIndex : snap.landlord;
  const deltas = v2?.deltas || snap.scores || [0, 0, 0];
  const names = snap.names || [];
  const isLd = (i) => i === L;
  const draw = Boolean(v2?.draw);
  const myDelta = Number(deltas[me]) || 0;
  const landlordWin = v2 ? v2.winnerSide === 'landlord' : !!snap.landlordWin;
  const meWon = draw ? false : (myDelta > 0 || (myDelta === 0 && (isLd(me) ? landlordWin : !landlordWin)));
  const role = (i) => (isLd(i) ? '地主' : '农民');
  const title = draw ? '本局流局' : `${role(me)}${meWon ? '胜利' : '失败'}`;
  const bombs = (v2 ? (v2.bombs || 0) + (v2.rockets || 0) : snap.bombCount) || 0;
  let sub;
  if (draw) sub = '三家都不叫 · 本局不计输赢';
  else if (v2?.spring || (snap.spring && landlordWin)) sub = '地主春天获胜 · 农民一张牌都没出';
  else if (v2?.antiSpring || (snap.spring && !landlordWin)) sub = '反春成功 · 地主只出了一手';
  else if (bombs) sub = `${meWon ? '反击成功 · ' : ''}本局打出 ${bombs} 个炸弹`;
  else sub = `叫 ${snap.bid || v2?.bid || 1} 分${snap.roomName ? ` · ${snap.roomName}` : ''}`;
  const avt = (i) => `${asset}avatar-${[1, 3, 2][i] || 1}.webp`;
  const order = [me, ...[0, 1, 2].filter((i) => i !== me && !isLd(i)), ...[0, 1, 2].filter((i) => i !== me && isLd(i))];
  const fd = v2?.farmerDoubles || [1, 1, 1];
  const shares = v2?.shares || [0, 0, 0];
  const anyCap = (v2?.carryLimited || []).some(Boolean);
  const rows = order.map((i) => {
    const tags = [isLd(i) ? { t: '地主', c: 'dz', crown: 1 } : { t: '农民' }];
    if (!isLd(i) && fd[i] > 1) tags.push({ t: fd[i] >= 4 ? '超级加倍' : '加倍', c: 'dbl' });
    if (i === me) tags.push({ t: '我', c: 'me' });
    if (v2?.carryLimited?.[i]) tags.push({ t: '封底', c: 'cap' });
    if (v2?.multipleCapped?.[i]) tags.push({ t: '封顶', c: 'cap' });
    let ex = '';
    if (v2 && !draw) {
      const farmers = [0, 1, 2].filter((k) => !isLd(k));
      if (isLd(i)) {
        const parts = farmers.map((k) => num(Math.abs(deltas[k])));
        ex = landlordWin ? `收 ${parts.join(' + ')}` : `付 2 份：${parts.join(' + ')}`;
      } else if (v2.carryLimited?.[i]) {
        ex = `携带 ${num(v2.carry?.[i])}，原应付 <b>${num(shares[i])}</b>`;
      } else if (i === me) {
        ex = `${fd[i] > 1 ? '我的份' : '每份'}：${esc(v2.formulas?.[i] || '')}`;
      } else {
        ex = `${fd[i] > 1 ? '加倍' : '未加倍'} · 份 ${num(shares[i])}`;
      }
    }
    let after = '';
    if (i === me && myCoins != null) after = `筹码 ${num(myCoins)}`;
    else if (v2?.carry?.[i] != null) after = `筹码 ${num(Math.max(0, Number(v2.carry[i]) + Number(deltas[i] || 0)))}`;
    return { seat: i, me: i === me, name: names[i] || `玩家${i + 1}`, avt: avt(i), avtHTML: i === me && avatarHTML ? avatarHTML(names[i]) : '', tags, ex, delta: Number(deltas[i]) || 0, after };
  });
  const base = v2?.roomBase ?? snap.stake ?? 0;
  let panel = `<h3>倍数明细<span>房间底分 <b>${esc(num(base))}</b></span></h3>`;
  if (draw) {
    panel += li('全不叫', `重发 ${TEXT_MAX(v2)} 次后流局`, '×0') + '<div class="cgs-li x1">流局不扣筹码 · 下一局重新随机首叫</div>';
  } else if (v2) {
    for (const it of v2.items || []) if (it.on) panel += li(it.label, it.note, `×${it.mul}`);
    if (!isLd(me) && fd[me] > 1) panel += li('我的加倍', '只影响自己的份', `×${fd[me]}`);
    if (v2.multipleCapped?.[me]) panel += li('封顶', `本场最多 ×${v2.capMultiple}`, `×${v2.capMultiple}`);
    const untrig = [...(v2.untriggered || [])];
    if (isLd(me) || fd[me] <= 1) untrig.push(isLd(me) ? '' : '加倍');
    let ut = untrig.filter(Boolean);
    // design wording: merge pairs that are both untriggered
    if (ut.includes('春天') && ut.includes('反春')) ut = ut.filter((x) => x !== '反春').map((x) => (x === '春天' ? '春天/反春' : x));
    if (ut.includes('地主加倍') && ut.includes('加倍')) ut = ut.filter((x) => x !== '地主加倍');
    if (ut.length) panel += `<div class="cgs-li x1">未触发 ×1：${esc(ut.join(' · '))}</div>`;
    const myShare = isLd(me) ? Math.abs(myDelta) : shares[me];
    const formula = isLd(me) ? (v2.formulas?.find((f, k) => f && k !== me) || '') : (v2.formulas?.[me] || '');
    panel += `<div class="cgs-formula"><span>${esc(formula)}</span><em>= ${esc(num(myShare))}</em></div>`;
  } else {
    // legacy variant (bombExtra etc.): show the simple product
    panel += li('倍数', '', `×${snap.multiplier || 1}`);
    if (snap.bombCount) panel += li('炸弹', `${snap.bombCount} 个`, '');
    panel += `<div class="cgs-formula"><span>${esc(num(base))} × ${esc(snap.multiplier || 1)}</span><em>= ${esc(num(Math.abs(myDelta)))}</em></div>`;
  }
  const foot = draw ? '' : anyCap ? '输赢不超过自己携带的筹码 · 地主少收的部分不会向他人补扣' : '地主收付 = 两位农民的份之和 · 输赢不超过自己携带的筹码';
  return {
    kind: 'ddz', mood: meWon ? 'win' : 'lose', bg: `${asset}bg-doudizhu.webp`, title, sub,
    mascot: `${asset}${meWon ? 'char-spirit-cheer' : 'char-spirit-sad'}.webp`, mascotX: meWon ? 4 : 10, mascotH: meWon ? 200 : 204,
    rows, foot, panel,
  };
}
function TEXT_MAX(v2) { return Number.isFinite(v2?.redeals) ? v2.redeals : "多"; }

/** Mahjong settle detail (games/mahjong/ui.js showSettle → tp:mj-settle) → design config */
export function mjSettleConfig(d, { asset = '', avatarHTML = null, myCoins = null } = {}) {
  const names = d.names || [];
  const deltas = (d.deltas || []).map((x) => Number(x) || 0);
  const hu = new Set(d.huOrder || (d.winner >= 0 ? [d.winner] : []));
  const isDraw = !hu.size && !(d.winner >= 0);
  const you = deltas[0] || 0;
  const meHu = hu.has(0);
  const winds = ['东', '南', '西', '北'];
  const avts = [1, 4, 2, 5];
  const rows = names.map((nm, i) => {
    const tags = [];
    if (hu.has(i)) tags.push({ t: (d.huOrder || []).length > 1 ? `胡${(d.huOrder || []).indexOf(i) + 1}` : '胡', c: 'hu' });
    else tags.push({ t: winds[i] || '' });
    if (d.dealer === i) tags.push({ t: '庄', c: 'cap' });
    if (i === 0) tags.push({ t: '我', c: 'me' });
    return { seat: i, me: i === 0, name: nm, avt: `${asset}avatar-${avts[i] || 1}.webp`, avtHTML: i === 0 && avatarHTML ? avatarHTML(nm) : '', tags, delta: deltas[i] || 0, after: i === 0 && myCoins != null ? `筹码 ${num(myCoins)}` : '' };
  });
  const reason = { wall_empty: '牌墙耗尽', three_hu: '三家胡牌', one_left: '仅剩一家', first_hu: '首胡结算' }[d.finishedReason] || '';
  const title = isDraw ? '流局' : meHu ? (d.selfDraw ? '自摸胡牌' : '胡牌') : you >= 0 ? '本局结束' : '对局失利';
  const sub = [d.modeName, reason, d.stake ? `底分 ${num(d.stake)}` : ''].filter(Boolean).join(' · ');
  const fans = Array.isArray(d.fans) ? d.fans : [];
  let panel = `<h3>${fans.length ? '番型明细' : '结算明细'}<span>底分 <b>${esc(num(d.stake || 0))}</b></span></h3>`;
  if (fans.length) {
    for (const f of fans) panel += li(f.name, '', `${f.fan} 番`);
  } else {
    // 番型数据未接入（P1-09），先给出可核对的结算来源
    panel += li('玩法', '', d.modeName || '麻将');
    if ((d.huOrder || []).length) panel += li('胡序', '', (d.huOrder || []).map((i) => names[i]).join(' → '));
    panel += li('结束原因', '', reason || (isDraw ? '流局' : '胡牌'));
  }
  panel += `<div class="cgs-formula"><span>本局 · 我</span><em>${esc(fmtDelta(you))}</em></div>`;
  return {
    kind: 'mj', mood: meHu || you > 0 ? 'win' : 'lose', compact: names.length > 3, bg: `${asset}bg-majiang.webp`, title, sub,
    mascot: `${asset}${meHu || you > 0 ? 'char-spirit-cheer' : 'char-spirit-sad'}.webp`, mascotX: 2, mascotH: 196, rows, panel,
  };
}

/** Guandan settle detail (games/guandan/ui.js showSettle → tp:gd-settle) → design config */
export function gdSettleConfig(d, { asset = '', avatarHTML = null, myCoins = null } = {}) {
  const names = d.names || [];
  const deltas = (d.deltas || []).map((x) => Number(x) || 0);
  const order = d.finishOrder || [0, 1, 2, 3];
  const rankOf = (s) => order.indexOf(s) + 1;
  const myTeamWin = (d.winnerTeam ?? (deltas[0] > 0 ? 0 : 1)) === 0;
  const patternLabel = { double_down: '双下', one_three: '单下', one_four: '末游' }[d.pattern] || '';
  const up = Number(d.levels) || ({ double_down: 3, one_three: 2, one_four: 1 }[d.pattern] || 1);
  const avts = [1, 3, 4, 2];
  const rows = [...order].map((s) => ({
    seat: s, me: s === 0, rank: rankOf(s), name: names[s] || `玩家${s + 1}`, avt: `${asset}avatar-${avts[s] || 1}.webp`,
    avtHTML: s === 0 && avatarHTML ? avatarHTML(names[s]) : '',
    tags: [s % 2 === 0 ? { t: '我方', c: 'team' } : { t: '对方', c: 'team opp' }, ...(s === 0 ? [{ t: '我', c: 'me' }] : [])],
    delta: deltas[s] || 0, after: s === 0 && myCoins != null ? `筹码 ${num(myCoins)}` : '',
  }));
  const from = Number(d.currentRank) || 2;
  const to = Number(d.nextRank) || from;
  const steps = [];
  if (myTeamWin && to > from) for (let r = from; r <= Math.min(to, 14); r++) steps.push(r);
  let panel = `<h3>升级结算<span>本局打 <b>${esc(GD_RANK[from] || from)}</b></span></h3>`;
  panel += `<div class="cgs-bigup"><span class="t">${myTeamWin ? `升 ${up} 级` : '对方升级'}</span>${patternLabel ? `<span class="u">${esc(patternLabel)}</span>` : ''}</div>`;
  if (steps.length) panel += `<div class="cgs-lvl">${steps.map((r, k) => `<i class="${k === 0 ? 'from' : k === steps.length - 1 ? 'to' : 'mid'}">${esc(GD_RANK[r] || r)}</i>`).join('')}</div>`;
  panel += li('我方', myTeamWin ? '下局级牌' : '保持不变', `打 ${GD_RANK[myTeamWin ? to : (d.myRank || from)] || to}`);
  panel += li('对方', myTeamWin ? '保持不变' : '下局级牌', `打 ${GD_RANK[myTeamWin ? (d.oppRank || from) : to] || to}`, ' style="border-bottom:0"');
  const top2 = order.slice(0, 2).map(rankOf);
  return {
    kind: 'gd', mood: myTeamWin ? 'win' : 'lose', compact: true, bg: `${asset}bg-xiangqi.webp`,
    title: myTeamWin ? '我方获胜' : '对方获胜',
    sub: [patternLabel, top2.length ? `${RANKS[1]} ${names[order[0]] || ''}` : ''].filter(Boolean).join(' · '),
    mascot: `${asset}${myTeamWin ? 'char-spirit-cheer' : 'char-spirit-sad'}.webp`, mascotX: 2, mascotH: 196, rows, panel,
  };
}


/* ---------------- DDZ scene (doudizhu-settlement-v2, 2026-11-29) ----------------
 * 立绘 scene + big 飘分 + remaining hands + compact 倍数卡. Pure builder (exported for tests);
 * the detailed row/panel layout above stays available for 麻将 / 掼蛋 and as the data source (cfg). */
const SUIT_RED = new Set(['♥', '♦']);
function miniCard(c) {
  const t = String(c?.t ?? '');
  const suit = t[0];
  const rank = t.slice(1);
  const joker = !/[♠♥♦♣]/.test(suit);
  if (joker) return `<i class="cgd-mc joker${c?.red ? ' red' : ''}"><b>${esc(t.replace(/王|joker/i, '').slice(0, 1) || '王')}</b><small>王</small></i>`;
  return `<i class="cgd-mc${SUIT_RED.has(suit) || c?.red ? ' red' : ''}"><b>${esc(rank)}</b><small>${esc(suit)}</small></i>`;
}
function remHTML(cards, left, top) {
  if (!cards?.length) return '';
  // ≤9 cards per row (design: 32px cards, 15px peek); a spring leaves 17 → two rows
  const rows = [];
  for (let i = 0; i < cards.length; i += 9) rows.push(cards.slice(i, i + 9));
  return `<div class="cgd-rem" style="left:${left}px;top:${top}px">${rows.map((r) => `<div class="cgd-remrow">${r.map(miniCard).join('')}</div>`).join('')}</div>`;
}
function bigScore(d, x, y, fs, draw) {
  if (draw) return '';
  const v = fmtDelta(d);
  return `<div class="cgd-big ${d >= 0 ? 'win' : 'lose'}" data-t="${esc(v)}" style="left:${x}px;top:${y}px;font-size:${fs}px"><span>${esc(v)}</span></div>`;
}
export function ddzSceneHTML(cfg, snap, { asset = '', avatarHTML = null, myCoins = null } = {}) {
  const me = Number.isInteger(snap.me) ? snap.me : 0;
  const v2 = snap.settleV2 || null;
  const L = Number.isInteger(v2?.landlordIndex) ? v2.landlordIndex : snap.landlord;
  const deltas = (v2?.deltas || snap.scores || [0, 0, 0]).map((x) => Number(x) || 0);
  const draw = Boolean(v2?.draw);
  const names = snap.names || [];
  const left = (me + 1) % 3;
  const right = (me + 2) % 3;
  const win = (i) => !draw && deltas[i] > 0;
  const role = (i) => (i === L ? '地主' : '农民');
  const lost = (i) => !draw && !win(i);
  const charOf = (i, base) => `${asset}${base}${lost(i) ? '-sad' : ''}.webp`;
  const who = (i, x, y) => `<div class="cgd-who${i === L ? ' dz' : ''}" style="left:${x}px;top:${y}px"><i></i>${esc(names[i] || `玩家${i + 1}`)} · ${role(i)}</div>`;
  const crown = (i, x, y) => (i === L ? `<svg class="cgd-crown" viewBox="0 0 24 20" style="left:${x}px;top:${y}px" aria-hidden="true"><path d="M2 17l1.5-11 5 5L12 3l3.5 8 5-5L22 17z" fill="#FFE06A" stroke="#8A5A18" stroke-width="1.5" stroke-linejoin="round"/></svg>` : '');
  const mine = win(me) ? 'char-spirit-cheer' : (draw ? 'char-spirit' : 'char-spirit-sad');
  const remain = snap.remain || [];
  // compact 倍数卡
  const base = v2?.roomBase ?? snap.stake ?? 0;
  const farmers = [0, 1, 2].filter((k) => k !== L);
  const shareTxt = [...new Set(farmers.map((k) => fmtDelta(deltas[k])))].join(' / ');
  let card;
  if (draw) {
    card = '<div class="cgd-li">全不叫 · 流局不扣筹码</div><div class="cgd-tot">下一局重新发牌</div>';
  } else {
    const items = v2 ? (v2.items || []).filter((it) => it.on) : [];
    let line = `底分<b>${esc(num(base))}</b>`;
    let mult = 1;
    if (v2) {
      for (const it of items) { line += `× ${esc(it.label)}<b>${esc(it.mul)}</b>`; mult *= Number(it.mul) || 1; }
      if (v2.multipleCapped?.[me]) line += `· 封顶<b>${esc(v2.capMultiple)}</b>`;
    } else {
      mult = Number(snap.multiplier) || 1;
      line += `× 倍数<b>${esc(mult)}</b>`;
    }
    const anyCap = (v2?.carryLimited || []).some(Boolean);
    card = `<div class="cgd-li">${line}</div><div class="cgd-tot">倍数 ×${esc(mult)} · 每位农民<b>${esc(shareTxt)}</b></div>${anyCap ? '<div class="cgd-note">输赢不超过携带筹码</div>' : ''}`;
  }
  const meName = names[me] || '我';
  const meTag = me === L ? '<i class="tg dz">地</i>' : '<i class="tg">农</i>';
  return `<div class="cg-stage cgs-stage cgs-ddz cgd-scene${win(me) ? ' is-win' : ' is-lose'}">
  ${stageHeadHTML({ ...cfg, sub: '' })}
  <div class="cgd-gshadow" style="left:252px;top:268px"></div>
  <img class="cgd-char" src="${esc(charOf(left, 'char-waiter'))}" style="left:268px;top:130px;height:146px" alt="">
  ${who(left, 254, 280)}${crown(left, 296, 118)}
  ${bigScore(deltas[left], 318, 92, 46, draw)}
  ${remHTML(remain[left], 340, 196)}
  <div class="cgd-gshadow" style="left:640px;top:268px"></div>
  <img class="cgd-char" src="${esc(charOf(right, 'char-teagirl'))}" style="left:654px;top:130px;height:150px" alt="">
  ${crown(right, 690, 118)}${who(right, 648, 282)}
  ${bigScore(deltas[right], 700, 66, 46, draw)}
  ${remHTML(remain[right], 506, 196)}
  <div class="cgd-gshadow" style="left:6px;top:322px;width:112px"></div>
  <img class="cgd-char" src="${esc(`${asset}${mine}.webp`)}" style="left:6px;top:156px;height:176px" alt="">
  ${bigScore(deltas[me], 82, 104, 52, draw)}
  <div class="cgd-acts"><button class="cg-btn cgd-glass" type="button" data-cg-settle="lobby">回大厅</button><button class="cg-btn cg-btn-gold cgd-lg" type="button" data-cg-settle="change">换桌</button><button class="cg-btn cg-btn-jade cgd-lg cgd-again" type="button" data-cg-settle="again">再来一局</button></div>
  <div class="cgd-plate">${(avatarHTML && avatarHTML(meName)) ? `<span class="avt">${avatarHTML(meName)}</span>` : `<img class="avt" src="${esc(asset)}avatar-1.webp" alt="">`}<div><div class="nm">${meTag}${esc(meName)}</div><div class="cn"><i class="coin"></i>${esc(myCoins != null ? num(myCoins) : '')}<span class="delta${deltas[me] < 0 ? ' neg' : ''}">${draw ? '' : esc(fmtDelta(deltas[me]))}</span></div></div></div>
  <div class="cgd-det">${card}</div>
</div>`;
}

/* ---------------- mount ---------------- */
let opts = { asset: './public/assets/chaguan-v2/', avatarHTML: null, readProfile: () => ({}) };
let current = null;
let dismissedId = '';

function fitStage(layer) {
  const stage = layer.querySelector('.cg-stage');
  if (!stage) return;
  const k = Math.min((layer.clientWidth || innerWidth) / STAGE_W, (layer.clientHeight || innerHeight) / STAGE_H);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}

const PROXY = {
  ddz: { again: () => document.getElementById('ddzResultAgain')?.click(), lobby: () => document.getElementById('ddzResultLobby')?.click(), change: () => window.__teaParlor?.changeTable?.() },
  mj: { again: () => document.getElementById('mgResultAgain')?.click(), lobby: () => document.getElementById('mgResultLobby')?.click(), change: () => window.__teaParlor?.changeTableMulti?.() },
  gd: { again: () => document.getElementById('mgResultAgain')?.click(), lobby: () => document.getElementById('mgResultLobby')?.click(), change: () => window.__teaParlor?.changeTableMulti?.() },
};

function layerEl() {
  let layer = document.getElementById('cgSettle');
  if (layer) return layer;
  layer = document.createElement('section');
  layer.id = 'cgSettle';
  layer.className = 'cg-stage-layer cg-settle-layer';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-label', '结算');
  layer.hidden = true;
  document.body.appendChild(layer);
  layer.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-cg-settle]') : null;
    if (!b || !current) return;
    ev.preventDefault();
    const act = b.getAttribute('data-cg-settle');
    const kind = current.kind;
    dismissedId = current.id;
    hide();
    try { PROXY[kind]?.[act]?.(); } catch (err) { console.warn('[cg-settle]', err); }
  });
  window.addEventListener('resize', () => { if (!layer.hidden) fitStage(layer); });
  return layer;
}

export function showSettlement(kind, detail) {
  if (!detail || document.documentElement.getAttribute('data-cg-ui') !== 'v2') return false;
  const id = `${kind}:${JSON.stringify(detail.scores || detail.deltas || detail.settleV2?.deltas || [])}:${JSON.stringify(detail.finishOrder || detail.huOrder || detail.landlord || '')}:${detail.round || ''}`;
  if (id === dismissedId) return false;
  // 麻将 JJ 皮肤: 胡牌结算直接画在牌桌上 (mahjong-jj.js)，不再盖整页结算
  if (kind === 'mj' && document.documentElement.classList.contains('cg-mj-jj')) { if (current?.kind === 'mj') hide(); return false; }
  const coinsRaw = opts.readProfile?.()?.coins;
  const myCoins = detail.myCoins != null ? detail.myCoins : (coinsRaw != null && coinsRaw !== '' ? Number(String(coinsRaw).replace(/[^\d.-]/g, '')) : null);
  const o = { asset: opts.asset, avatarHTML: opts.avatarHTML, myCoins: Number.isFinite(myCoins) ? myCoins : null };
  const cfg = kind === 'mj' ? mjSettleConfig(detail, o) : kind === 'gd' ? gdSettleConfig(detail, o) : ddzSettleConfig(detail, o);
  const layer = layerEl();
  layer.innerHTML = kind === 'ddz' && !detail.legacyRows ? ddzSceneHTML(cfg, detail, o) : settlementStageHTML(cfg);
  layer.dataset.kind = kind;
  layer.hidden = false;
  current = { kind, id };
  document.documentElement.classList.add('cg-settle-on');
  document.documentElement.classList.toggle('cg-settle-ddz', kind === 'ddz');
  fitStage(layer);
  requestAnimationFrame(() => fitStage(layer));
  return true;
}

export function hide() {
  const layer = document.getElementById('cgSettle');
  if (layer) layer.hidden = true;
  current = null;
  document.documentElement.classList.remove('cg-settle-on', 'cg-settle-ddz');
}

export function mountSettlement(o = {}) {
  opts = { ...opts, ...o };
  for (const k of ['ddz', 'mj', 'gd']) {
    window.addEventListener(`tp:${k}-settle`, (e) => showSettlement(k, e.detail));
    window.addEventListener(`tp:${k}-settle-hide`, () => { if (current?.kind === k) hide(); });
  }
  const tv = document.getElementById('tableView');
  if (tv) new MutationObserver(() => { if (tv.hidden && current?.kind === 'ddz') hide(); }).observe(tv, { attributes: true, attributeFilter: ['hidden'] });
  const mv = document.getElementById('multiGameView');
  if (mv) new MutationObserver(() => { if (mv.hidden && (current?.kind === 'mj' || current?.kind === 'gd')) hide(); }).observe(mv, { attributes: true, attributeFilter: ['hidden'] });
  try {
    const snap = window.__teaParlor?.ddzSettleSnapshot?.();
    if (snap) showSettlement('ddz', snap);
  } catch (_) { /* ignore */ }
}
