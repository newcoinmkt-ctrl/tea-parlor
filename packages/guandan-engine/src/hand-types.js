/**
 * 掼蛋牌型识别与逢人配组牌
 *
 * identifyGuanDanHand(cards, currentRank) → HandResult[]
 *   - 无逢人配：判断是否恰好构成一种合法牌型
 *   - 有 1~2 张逢人配：穷举替代，返回所有合法解释，按牌力降序
 */

import {
  isWild,
  cardText,
} from './card.js';

/** @typedef {import('./card.js').Card} Card */

/** @enum {number} 类别序（越大越强；同类别再比 primary） */
export const HandType = Object.freeze({
  SINGLE: 1,
  PAIR: 2,
  TRIPLE: 3,
  TRIPLE_PAIR: 4,       // 三带二
  CONSEC_PAIRS: 5,      // 木板/板凳：恰好三连对
  CONSEC_TRIPLES: 6,    // 钢板：恰好两个连续三张
  STRAIGHT: 7,          // 五张顺
  STRAIGHT_FLUSH: 8,    // 同花顺（也是特殊炸弹）
  BOMB: 9,              // 4+ 同点炸弹
  JOKER_BOMB: 10,       // 天王炸
});

export const HAND_TYPE_NAME = Object.freeze({
  [HandType.SINGLE]: '单张',
  [HandType.PAIR]: '对子',
  [HandType.TRIPLE]: '三张',
  [HandType.TRIPLE_PAIR]: '三带二',
  [HandType.CONSEC_PAIRS]: '三连对',
  [HandType.CONSEC_TRIPLES]: '钢板',
  [HandType.STRAIGHT]: '顺子',
  [HandType.STRAIGHT_FLUSH]: '同花顺',
  [HandType.BOMB]: '炸弹',
  [HandType.JOKER_BOMB]: '天王炸',
});

/**
 * @typedef {object} HandResult
 * @property {number} type
 * @property {string} name
 * @property {number} primary       主点数 / 连对最高点 / 顺高点 / 炸弹点数
 * @property {number} length        张数或连对数/钢板节数
 * @property {number} bombSize      炸弹张数（非炸弹为 0；同花顺记 5）
 * @property {number} power         可比强度（越大越大，含 currentRank 点序）
 * @property {number[]} pattern     逻辑点数序列（已代入逢人配）
 * @property {Record<number, number>} [wildAs]  逢人配映射到的点数
 * @property {boolean} usesWild
 * @property {Card[]} cards
 */

// ─── 点数序（级牌仅次于王，高于 A） ───

/**
 * 逻辑点数强度（用于同牌型比点）
 * 大王(17) > 小王(16) > 级牌(currentRank) > A(14) > K > … > 3 > 2
 *
 * @param {number} rank
 * @param {number} currentRank 2–14
 * @returns {number} 越大越大
 */
export function rankStrength(rank, currentRank) {
  const r = Number(rank);
  const lv = Number(currentRank);
  if (r === 17) return 100; // 大王
  if (r === 16) return 99;  // 小王
  if (r === lv) return 15;  // 级牌：高于 A(14)
  if (r >= 2 && r <= 14) return r;
  return 0;
}

/**
 * 是否炸弹类（可压普通牌型）
 * @param {HandResult} hand
 */
export function isBombLike(hand) {
  if (!hand) return false;
  return (
    hand.type === HandType.JOKER_BOMB
    || hand.type === HandType.BOMB
    || hand.type === HandType.STRAIGHT_FLUSH
  );
}

/**
 * 炸弹压制层级（越大越强）
 *
 * 天王炸 > 8+炸 > 7炸 > 6炸 > 同花顺 > 5炸 > 4炸 > 0(非炸)
 *
 * 同花顺按「5 张特殊炸弹」处理；与 5 张普通炸同张数时同花顺更高（tier 已保证）。
 *
 * @param {HandResult} hand
 * @returns {number}
 */
export function bombTier(hand) {
  if (!hand) return 0;
  if (hand.type === HandType.JOKER_BOMB) return 1000;

  if (hand.type === HandType.STRAIGHT_FLUSH) {
    // 位于 6 炸与 5 炸之间；若将来有更长同花顺可用 length
    const n = hand.bombSize || hand.length || 5;
    // 5 张同花顺 = 550；更长则略抬（仍低于 6 炸 600）
    return 500 + Math.min(99, n * 10);
  }

  if (hand.type === HandType.BOMB) {
    const n = hand.bombSize || hand.length || 0;
    if (n >= 8) return 800 + n; // 808, 809, …
    if (n === 7) return 700;
    if (n === 6) return 600;
    if (n === 5) return 500;
    if (n === 4) return 400;
    if (n > 0) return 300 + n;
    return 0;
  }

  return 0;
}

function primaryStrength(hand, currentRank) {
  if ([HandType.STRAIGHT, HandType.STRAIGHT_FLUSH, HandType.CONSEC_PAIRS, HandType.CONSEC_TRIPLES].includes(hand.type)) {
    return hand.primary;
  }
  return rankStrength(hand.primary, currentRank);
}

/**
 * 综合牌力（识别排序 / 调试）
 * @param {number} type
 * @param {number} primary
 * @param {number} [length]
 * @param {number} [bombSize]
 * @param {number} [currentRank=2]
 */
export function handPower(type, primary, length = 0, bombSize = 0, currentRank = 2) {
  const probe = { type, primary, length, bombSize };
  const tier = bombTier(probe);
  const rs = primaryStrength(probe, currentRank);
  if (tier > 0) {
    // 炸弹链：tier 主序，再比点数
    return tier * 1_000_000 + rs;
  }
  // 普通牌型：type + 张数/连数 + 点数
  return type * 10_000_000 + (length || 1) * 100_000 + rs;
}

/**
 * handA 是否能压过 handB（可出牌压制）
 *
 * @param {HandResult} handA  拟出之牌
 * @param {HandResult} handB  上家牌
 * @param {number} currentRank  当前打级 2–14
 * @returns {boolean}
 */
export function canSuppress(handA, handB, currentRank) {
  if (!handA || !handB) return false;
  if (currentRank < 2 || currentRank > 14) {
    throw new RangeError('currentRank must be 2–14');
  }

  const tierA = bombTier(handA);
  const tierB = bombTier(handB);

  // ── 炸弹 vs 非炸弹 ──
  if (tierA > 0 && tierB === 0) return true;
  if (tierA === 0 && tierB > 0) return false;

  // ── 双方均为炸弹类 ──
  if (tierA > 0 && tierB > 0) {
    if (tierA !== tierB) return tierA > tierB;

    // 同层按对应牌型的主点比较
    // 例：同花顺 vs 同花顺；4 炸 vs 4 炸；8 炸 vs 9 炸已在 tier 区分
    return primaryStrength(handA, currentRank) > primaryStrength(handB, currentRank);
  }

  // ── 双方普通牌型 ──
  // 必须同类型且张数/节数相同
  if (handA.type !== handB.type) return false;

  const lenA = handA.length || handA.cards?.length || 0;
  const lenB = handB.length || handB.cards?.length || 0;
  if (lenA !== lenB) return false;

  // 三连对 / 钢板：length 已是节数；顺子均为 5
  return primaryStrength(handA, currentRank) > primaryStrength(handB, currentRank);
}

/**
 * 比较两手：>0 A 大，<0 B 大，0 相等（均不可互相压制时可能平）
 * @param {HandResult} a
 * @param {HandResult} b
 * @param {number} [currentRank=2]
 */
export function compareGuanDanHands(a, b, currentRank = 2) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (canSuppress(a, b, currentRank)) return 1;
  if (canSuppress(b, a, currentRank)) return -1;
  // 无法互相压制且非同型：用 power 兜底排序
  const pa = a.power ?? handPower(a.type, a.primary, a.length, a.bombSize, currentRank);
  const pb = b.power ?? handPower(b.type, b.primary, b.length, b.bombSize, currentRank);
  if (pa !== pb) return pa > pb ? 1 : -1;
  return 0;
}

function result(type, primary, cards, extra = {}) {
  const length = extra.length ?? cards.length;
  const bombSize = extra.bombSize ?? (type === HandType.STRAIGHT_FLUSH ? 5 : 0);
  const currentRank = extra.currentRank ?? 2;
  return {
    type,
    name: HAND_TYPE_NAME[type],
    primary,
    length,
    bombSize,
    power: handPower(type, primary, length, bombSize, currentRank),
    pattern: extra.pattern || [],
    wildAs: extra.wildAs || null,
    usesWild: !!extra.usesWild,
    cards: cards.map((c) => ({ rank: c.rank, suit: c.suit, id: c.id })),
  };
}

// ─── 无百搭时的硬识别 ───

/**
 * 不含逢人配（或已代入）的纯点数多重集是否合法
 * @param {number[]} ranks  每张牌一个点数，已展开；王用 16/17
 * @param {Card[]} cards
 * @param {{ flushSuit?: number|null }} [opts]
 */
export function identifyFixedRanks(ranks, cards, opts = {}) {
  const n = ranks.length;
  if (n === 0) return [];
  const cr = opts.currentRank ?? 2;
  const R = (type, primary, extra = {}) =>
    result(type, primary, cards, { ...extra, currentRank: cr });

  if (n === 4 && ranks.filter((r) => r === 16).length === 2 && ranks.filter((r) => r === 17).length === 2) {
    return [R(HandType.JOKER_BOMB, 17, { pattern: [17, 17, 16, 16], bombSize: 4 })];
  }

  /** @type {Map<number, number>} */
  const cnt = new Map();
  for (const r of ranks) cnt.set(r, (cnt.get(r) || 0) + 1);
  const entries = [...cnt.entries()].sort((a, b) => a[0] - b[0]);
  const distinct = entries.map((e) => e[0]);

  // 炸弹：同一点数 4+
  if (entries.length === 1 && entries[0][0] <= 14 && entries[0][1] >= 4) {
    const r = entries[0][0];
    const sz = entries[0][1];
    return [R(HandType.BOMB, r, {
      pattern: Array(sz).fill(r),
      bombSize: sz,
      length: sz,
    })];
  }

  // 单 / 对 / 三
  if (entries.length === 1) {
    const r = entries[0][0];
    const c = entries[0][1];
    if (c === 1) return [R(HandType.SINGLE, r, { pattern: [r] })];
    if (c === 2) return [R(HandType.PAIR, r, { pattern: [r, r] })];
    if (c === 3 && r <= 14) return [R(HandType.TRIPLE, r, { pattern: [r, r, r] })];
  }

  // 三带二
  if (n === 5 && entries.length === 2) {
    const [a, b] = entries[0][1] === 3 ? [entries[0], entries[1]] : [entries[1], entries[0]];
    if (a[0] <= 14 && a[1] === 3 && b[1] === 2) {
      return [R(HandType.TRIPLE_PAIR, a[0], {
        pattern: [a[0], a[0], a[0], b[0], b[0]],
        length: 5,
      })];
    }
  }

  // 序列中的级牌按原点数；A 可以在最前作为 1。
  const seq = sequenceRanks(distinct);
  if (!seq) return [];
  const hi = seq.at(-1);
  if (entries.length === 3 && entries.every((e) => e[1] === 2)) {
    return [R(HandType.CONSEC_PAIRS, hi, { pattern: expandPairs(seq, 2), length: 3 })];
  }
  if (entries.length === 2 && entries.every((e) => e[1] === 3)) {
    return [R(HandType.CONSEC_TRIPLES, hi, { pattern: expandPairs(seq, 3), length: 2 })];
  }

  if (n === 5 && entries.length === 5) {
    const naturalFlush = cards.every((c) => c.suit === cards[0].suit);
    const isFlush = opts.flushSuit == null ? naturalFlush : opts.flushSuit > 0;
    return [R(isFlush ? HandType.STRAIGHT_FLUSH : HandType.STRAIGHT, hi, { pattern: seq })];
  }

  return [];
}

function expandPairs(distinct, mult) {
  const out = [];
  for (const r of distinct) {
    for (let i = 0; i < mult; i++) out.push(r);
  }
  return out;
}

function sequenceRanks(ascending) {
  if (!ascending.length || ascending.at(-1) > 14) return null;
  if (ascending.every((rank, i) => rank === ascending[0] + i)) return ascending;
  if (ascending.at(-1) === 14 && ascending.slice(0, -1).every((rank, i) => rank === i + 2)) {
    return [14, ...ascending.slice(0, -1)];
  }
  return null;
}

// ─── 逢人配穷举 ───

/**
 * 主入口
 * @param {Card[]} cards
 * @param {number} currentRank  当前打的级 2–14
 * @returns {HandResult[]}  所有合法解释，按 power 降序
 */
export function identifyGuanDanHand(cards, currentRank) {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  if (currentRank < 2 || currentRank > 14) {
    throw new RangeError('currentRank must be 2–14');
  }

  const wildCards = cards.filter((c) => isWild(c, currentRank));
  const fixedCards = cards.filter((c) => !isWild(c, currentRank));
  const wildCount = wildCards.length;

  // 红心级牌单出时按原点数；两副牌最多两张逢人配。
  if (cards.length === 1 || wildCount === 0 || wildCount > 2) {
    return identifyFixedRanks(cards.map((c) => c.rank), cards, { currentRank });
  }

  // 将逢人配当普通红心级牌（非百搭）也可尝试
  const asNormal = identifyFixedRanks(cards.map((c) => c.rank), cards, { currentRank });
  /** @type {HandResult[]} */
  const results = [...asNormal];

  if (wildCount >= 1 && wildCount <= 2) {
    const assignments = enumerateWildAssignments(fixedCards, wildCount);
    for (const asg of assignments) {
      const ranks = [
        ...fixedCards.map((c) => c.rank),
        ...asg.ranks,
      ];
      const found = identifyFixedRanks(ranks, cards, { flushSuit: asg.flushSuit, currentRank });
      for (const f of found) {
        f.usesWild = true;
        f.wildAs = asg.wildAs;
        results.push(f);
      }
    }
  }

  return sortResults(dedupeResults(results));
}

function sortResults(arr) {
  return arr.slice().sort((a, b) => b.power - a.power || b.type - a.type);
}

function dedupeResults(arr) {
  const seen = new Set();
  const out = [];
  for (const r of arr) {
    const key = `${r.type}|${r.primary}|${r.length}|${r.bombSize}|${(r.pattern || []).join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * 枚举逢人配可替代的点数（不可替王）
 * 并对同花顺尝试指定花色
 *
 * @param {Card[]} fixedCards
 * @param {number} wildCount 1|2
 */
function enumerateWildAssignments(fixedCards, wildCount) {
  const suits = fixedCards.map((card) => card.suit);
  const flushSuit = suits[0] > 0 && suits.every((suit) => suit === suits[0]) ? suits[0] : 0;
  const out = [];
  for (let first = 2; first <= 14; first++) {
    for (let second = 2; second <= (wildCount === 1 ? 2 : 14); second++) {
      const ranks = wildCount === 1 ? [first] : [first, second];
      const wildAs = Object.fromEntries(ranks.entries());
      out.push({ ranks, wildAs, flushSuit: 0 });
      if (flushSuit && ranks.length + fixedCards.length === 5) out.push({ ranks, wildAs, flushSuit });
    }
  }
  return out;
}

/**
 * 取最大牌型解释
 * @param {Card[]} cards
 * @param {number} currentRank
 * @returns {HandResult|null}
 */
export function bestGuanDanHand(cards, currentRank) {
  const all = identifyGuanDanHand(cards, currentRank);
  return all[0] || null;
}

/** Use the strongest legal lead, or the smallest interpretation that beats the previous play. */
export function selectGuanDanPlay(cards, currentRank, previous = null) {
  const choices = identifyGuanDanHand(cards, currentRank);
  if (!previous) return choices[0] || null;
  return choices.filter((choice) => canSuppress(choice, previous, currentRank))
    .sort((a, b) => compareGuanDanHands(a, b, currentRank))[0] || null;
}

/**
 * 调试：牌组描述
 */
export function describeCards(cards, currentRank) {
  return (cards || []).map((c) => {
    const t = cardText(c);
    return isWild(c, currentRank) ? `${t}*` : t;
  }).join(' ');
}
