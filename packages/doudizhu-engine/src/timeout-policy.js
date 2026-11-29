/**
 * P0-04 · 超时 / 托管 / 最后一张自动出（S1 口径，纯函数）
 *  - 叫分超时 = 不叫（并进入托管，由调用方决定）
 *  - 出牌超时：首出（自由出牌）→ 出最小单张；跟牌 → 不出
 *  - 剩最后 1 张且合法可出 → 自动出
 */
export function smallestSingle(hand = []) {
  if (!hand.length) return null;
  return hand.slice().sort((a, b) => (a.rank - b.rank) || String(a.suit ?? '').localeCompare(String(b.suit ?? '')) || String(a.id).localeCompare(String(b.id)))[0];
}

/** @returns {{kind:'bid',score:0}|{kind:'play',cards:object[]}|{kind:'pass'}|null} */
export function timeoutAction({ phase, hand = [], mustFollow = false, prevHand = null, parseHand, canBeat } = {}) {
  if (phase === 'bid') return { kind: 'bid', score: 0 };
  if (phase !== 'play') return null;
  if (mustFollow) return (prevHand && autoLastCard({ hand, prevHand, parseHand, canBeat })) || { kind: 'pass' };
  const c = smallestSingle(hand);
  return c ? { kind: 'play', cards: [c] } : null;
}

/** Auto play the last card when legal (lead, or beats the single on table). */
export function autoLastCard({ hand = [], prevHand = null, parseHand, canBeat } = {}) {
  if (hand.length !== 1) return null;
  if (!prevHand) return { kind: 'play', cards: [hand[0]] };
  try {
    const parsed = parseHand ? parseHand([hand[0]]) : null;
    if (parsed && canBeat && canBeat(prevHand, parsed)) return { kind: 'play', cards: [hand[0]] };
  } catch { /* ignore */ }
  return null;
}
