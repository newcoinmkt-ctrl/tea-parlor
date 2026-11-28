/**
 * P0-08 掼蛋 v2 · pure helpers (no DOM). Used by games/guandan/ui.js + ui/chaguan-v2/guandan.js.
 * Engine functions are injected (`eng`) so this module stays importable from node tests
 * (browser passes /vendor/guandan-engine exports, tests pass packages/guandan-engine/src).
 */

export const GD_RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王' };
const SUIT_CODE = { 1: 'd', 2: 'c', 3: 'h', 4: 's' };

export function gdRankLabel(r) { return GD_RANK_LABEL[r] || String(r); }

/** engine card {rank,suit} → v2 cardHTML args */
export function gdCardFace(c, currentRank) {
  if (!c) return { rank: '?', suit: 's', wild: false };
  if (c.rank === 17) return { rank: 'BJ', suit: '', wild: false };
  if (c.rank === 16) return { rank: 'SJ', suit: '', wild: false };
  const rank = c.rank === 15 ? '2' : gdRankLabel(c.rank);
  const wild = Number(c.suit) === 3 && Number(c.rank) === Number(currentRank);
  return { rank, suit: SUIT_CODE[c.suit] || 's', wild };
}

/**
 * Two-row hand layout (design guandan-playing: 14 top / 13 bottom, W48 step 29, centred on cx).
 * Returns [{ id, row, x, y, z }] in input order. All 27 fit inside the 844 stage with no clipping.
 */
export function gdHandRows(cards, { cx = 452, top1 = 272, top2 = 322, w = 48, step = 29, maxW = 600 } = {}) {
  const n = cards.length;
  if (!n) return [];
  const n1 = n > 14 ? Math.ceil(n / 2) : n;
  const rows = n > 14 ? [cards.slice(0, n1), cards.slice(n1)] : [cards];
  const out = [];
  rows.forEach((row, ri) => {
    const N = row.length;
    const st = N > 1 ? Math.min(step, (maxW - w) / (N - 1)) : step;
    const x0 = cx - (w + (N - 1) * st) / 2;
    row.forEach((c, i) => out.push({ id: c.id, row: ri, x: Math.round(x0 + i * st), y: rows.length === 1 ? top2 : (ri ? top2 : top1), z: ri * 100 + i }));
  });
  return out;
}

/** Every distinct legal "hint" play, small → large, bombs last (cycled by 提示). */
export function gdHintList(hand, lastCards, currentRank, eng) {
  if (!Array.isArray(hand) || !hand.length || !eng) return [];
  const { bestGuanDanHand, canSuppress, isBombLike } = eng;
  const last = Array.isArray(lastCards) && lastCards.length ? bestGuanDanHand(lastCards, currentRank) : null;
  const byRank = new Map();
  for (const c of hand) { if (!byRank.has(c.rank)) byRank.set(c.rank, []); byRank.get(c.rank).push(c); }
  const cands = [];
  const push = (cards) => {
    const h = bestGuanDanHand(cards, currentRank);
    if (!h) return;
    if (last && !canSuppress(h, last, currentRank)) return;
    cands.push({ h, cards });
  };
  const want = last ? (lastCards.length) : 0;
  for (const [, grp] of byRank) {
    for (let k = 1; k <= Math.min(grp.length, 8); k++) {
      if (k >= 4 || !last || k === want) push(grp.slice(0, k));
    }
  }
  const jokers = hand.filter((c) => c.rank >= 16);
  if (jokers.length === 4) push(jokers);
  const bomb = (x) => (isBombLike ? isBombLike(x.h) : x.cards.length >= 4);
  const seen = new Set();
  return cands
    .sort((a, b) => (bomb(a) - bomb(b)) || (a.cards.length - b.cards.length) || ((a.h.primary ?? 0) - (b.h.primary ?? 0)))
    .filter((x) => { const k = x.cards.map((c) => c.id).sort().join(','); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((x) => x.cards.map((c) => c.id));
}

/** Next hint in the cycle given the previously shown one (wraps). */
export function gdNextHint(list, prevKey) {
  if (!list.length) return null;
  const keys = list.map((ids) => [...ids].sort().join(','));
  const i = prevKey ? keys.indexOf(prevKey) : -1;
  const ids = list[(i + 1) % list.length];
  return { ids, key: keys[(i + 1) % list.length] };
}

/**
 * Snapshot (local engine or Colyseus publicState mapped by ui.js) → v2 view model.
 * seat 0 = me, 2 = 队友 (top), 1 = 右手对手, 3 = 左手对手 (counter-clockwise turn order).
 */
export function gdViewModel(snap, ctx = {}) {
  if (!snap) return null;
  const rank = snap.currentRank ?? 2;
  const tl = snap.settlement?.teamLevels || [rank, 2];
  const myTeam = Number.isInteger(snap.myTeam) ? snap.myTeam : 0;
  const names = snap.names || [];
  const seats = [0, 1, 2, 3].map((i) => ({
    seat: i,
    name: names[i] || `玩家${i + 1}`,
    count: snap.handCounts?.[i] ?? 0,
    tag: i === 0 ? '我方' : i === 2 ? '队友' : '对手',
    mate: i === 2,
    isTurn: snap.phase === 'play' && snap.currentSeat === i,
    played: (snap.seatPlays?.[i]?.cards || []).map((c) => gdCardFace(c, rank)),
    passed: Boolean(ctx.passedSeats?.includes(i)),
    place: (snap.finished || []).indexOf(i),
    offline: Boolean(snap.offlineSeats?.[i]),
  }));
  const leading = !snap.lastPlay || snap.lastPlay.seat === 0;
  return {
    rank,
    rankLabel: gdRankLabel(rank),
    wildLabel: `♥${gdRankLabel(rank)}`,
    myLevel: gdRankLabel(tl[myTeam] ?? rank),
    oppLevel: gdRankLabel(tl[1 - myTeam] ?? 2),
    seats,
    myTurn: Boolean(snap.humanTurn),
    canPass: Boolean(snap.humanTurn) && !leading,
    settling: snap.phase === 'settle',
    trustee: Boolean(snap.myTrustee || snap.myFullTrustee),
    clock: Number.isFinite(ctx.turnLeft) ? Math.max(0, ctx.turnLeft) : null,
    message: snap.message || '',
  };
}
