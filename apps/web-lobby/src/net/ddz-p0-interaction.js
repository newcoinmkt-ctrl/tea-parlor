/**
 * P0-03 / P0-04 · 斗地主交互纯函数（无 DOM），供 app.js 使用并单测。
 */

/** Stable signature of what we are hinting against (prev hand + my hand). */
export function hintKey(hand = [], prevCards = null) {
  const h = hand.map((c) => c.id).join(',');
  const p = prevCards ? prevCards.map((c) => c.id).join(',') : 'lead';
  return `${p}|${h}`;
}

function weightOf(play) {
  if (!play) return 0;
  const w = Number(play.weight);
  return Number.isFinite(w) ? w : 0;
}

/**
 * 提示循环：从小到大给出可压组合；再次点击给下一组；到末尾回到第一组。
 * @param {{key:string,index:number}|null} prevState
 * @param {{hand:object[], prev:object|null, findBeatingHands:Function, key:string}} o
 * @returns {{cards:object[]|null, index:number, total:number, state:{key:string,index:number}}}
 */
export function nextHint(prevState, o) {
  let list = [];
  try { list = (o.findBeatingHands(o.hand, o.prev) || []).filter((x) => x && x.cards && x.cards.length); } catch { list = []; }
  // 先非炸弹（小→大），炸弹/火箭最后
  const isBomb = (x) => x.type === 'bomb' || x.type === 'rocket' || x.type === 'chain_bomb';
  list.sort((a, b) => (isBomb(a) - isBomb(b)) || (weightOf(a) - weightOf(b)) || (a.cards.length - b.cards.length));
  // de-dup by card ids
  const seen = new Set();
  list = list.filter((x) => { const k = x.cards.map((c) => c.id).sort().join(','); if (seen.has(k)) return false; seen.add(k); return true; });
  if (!list.length) return { cards: null, index: -1, total: 0, state: { key: o.key, index: -1 } };
  const index = prevState && prevState.key === o.key ? (prevState.index + 1) % list.length : 0;
  return { cards: list[index].cards, type: list[index].type, index, total: list.length, state: { key: o.key, index } };
}

/** 操作条状态：首出（自由出牌）不显示「不出」；非法选择「出牌」置灰且不发包。 */
export function ddzActionState({ myPlay = false, isLead = false, selectionLegal = false } = {}) {
  return {
    showPass: Boolean(myPlay && !isLead),
    passEnabled: Boolean(myPlay && !isLead),
    playEnabled: Boolean(myPlay && selectionLegal),
    hintEnabled: Boolean(myPlay),
  };
}

/** Drag-select should block page / TG scroll once the finger moved into a range-select pan. */
export function shouldBlockScroll({ dragActive = false, dragMoved = false } = {}) {
  return Boolean(dragActive && dragMoved);
}

/**
 * P0-04 · local/online clock spec. Online uses server deadline (offset by server clock skew).
 * @returns {{key:string, endsAt:number, seconds:number, mine:boolean}|null}
 */
export function ddzClockSpec(game, rules, { human = 0, now = Date.now() } = {}) {
  if (!game || !rules) return null;
  if (game.online && game.turn && game.turn.deadline) {
    const skew = Number(game.serverNow) ? (now - Number(game.serverRecvAt || now)) : 0;
    const local = Number(game.serverNow) ? Number(game.turn.deadline) - Number(game.serverNow) + Number(game.serverRecvAt || now) : Number(game.turn.deadline);
    void skew;
    return { key: `srv:${game.turn.seat}:${game.turn.deadline}`, endsAt: local, seconds: game.turn.seconds, mine: game.turn.seat === human };
  }
  if (game.phase === 'bid') {
    return { key: `bid:${game.bidTurn}:${game.bidCount}:${game.redealCount || 0}`, endsAt: 0, seconds: rules.bidSeconds, mine: game.bidTurn === human };
  }
  if (game.phase === 'double') {
    return { key: `dbl:${(game.doubleDecided || []).join('')}`, endsAt: 0, seconds: rules.bidSeconds, mine: !(game.doubleDecided || [])[human] };
  }
  if (game.phase === 'play') {
    const lead = !game.lastPlay || game.lastPlay.player === game.currentPlayer;
    return {
      key: `play:${game.currentPlayer}:${(game.playedCards || []).length}:${game.passCount || 0}`,
      endsAt: 0,
      seconds: lead ? rules.leadSeconds : rules.playSeconds,
      mine: game.currentPlayer === human,
      lead,
    };
  }
  return null;
}
