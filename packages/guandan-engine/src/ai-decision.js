/**
 * 掼蛋 2v2 AI + 简易防通牌检测
 */

import { teammateOf, sameTeam } from './tribute.js';
import {
  identifyGuanDanHand,
  compareGuanDanHands,
  canSuppress,
  HandType,
  isBombLike,
} from './hand-types.js';
import { isWild, straightChainRanks } from './card.js';

/** @enum {string} */
export const GuanDanAIAction = Object.freeze({
  PASS: 'PASS',
  PLAY: 'PLAY',
});

/**
 * @typedef {object} GuanDanAIPlayer
 * @property {number} seat
 * @property {import('./card.js').Card[]} hand
 * @property {string} [id]
 */

/**
 * @typedef {object} GuanDanGameState
 * @property {number} currentRank
 * @property {number} currentSeat
 * @property {number|null} lastPlaySeat
 * @property {object|null} lastHand  HandResult
 * @property {import('./card.js').Card[]|null} lastCards
 * @property {number[]} handCounts  四人剩余张数
 * @property {number[]} [activeSeats]
 * @property {Array<object>} [legalPlays]  可选预计算合法出牌 HandResult[]
 */

/**
 * 主决策
 * @param {GuanDanAIPlayer} aiPlayer
 * @param {GuanDanGameState} gameState
 */
export function makeGuanDanAIDecision(aiPlayer, gameState) {
  const seat = Number(aiPlayer.seat);
  const mate = teammateOf(seat);
  const hand = aiPlayer.hand || [];
  const rank = gameState.currentRank ?? 2;
  const counts = gameState.handCounts || [hand.length, 0, 0, 0];
  const mateCount = counts[mate] ?? 27;
  const enemies = [0, 1, 2, 3].filter((s) => !sameTeam(s, seat));
  const enemyMin = Math.min(...enemies.map((s) => counts[s] ?? 27));

  const last = gameState.lastHand || null;
  const lastSeat = gameState.lastPlaySeat;
  const free = !last || lastSeat == null || lastSeat === seat;

  // 队友刚出且牌少 → 尽量过牌
  if (!free && lastSeat != null && sameTeam(lastSeat, seat) && mateCount <= 8) {
    // 除非自己能一次出完
    const finish = findFinishingPlay(hand, rank, last);
    if (finish) {
      return playResult(finish, 'finish_now');
    }
    return { action: GuanDanAIAction.PASS, reason: 'protect_teammate', mateCount };
  }

  const candidates = listCandidatePlays(hand, rank, free ? null : last);
  if (!candidates.length) {
    return { action: GuanDanAIAction.PASS, reason: free ? 'no_legal' : 'cannot_beat' };
  }

  // 敌方 1–2 张：优先多张牌型压制
  if (!free && enemyMin <= 2) {
    const multi = candidates
      .filter((h) => (h.cards?.length || h.length || 0) >= 2 || isBombLike(h))
      .sort((a, b) => scorePlay(b, true) - scorePlay(a, true));
    if (multi[0]) {
      return playResult(multi[0], 'crush_short_enemy');
    }
  }

  // 自由出牌：少拆逢人配、优先非炸走牌
  if (free) {
    const sorted = candidates.slice().sort((a, b) =>
      scorePlay(b) - scorePlay(a));
    return playResult(sorted[0], 'free_lead');
  }

  // 跟牌：最小能压的一手，保留大炸
  const sorted = candidates.slice().sort((a, b) =>
    compareGuanDanHands(a, b, rank) || Number(a.usesWild) - Number(b.usesWild));
  // 队友出的中大牌：若非短牌已在上面 pass；此处是敌方
  return playResult(sorted[0], 'follow_min');
}

function playResult(hand, reason) {
  return {
    action: GuanDanAIAction.PLAY,
    hand,
    cards: hand.cards || [],
    reason,
  };
}

function findFinishingPlay(hand, rank, last) {
  return identifyGuanDanHand(hand, rank).find((play) => !last || canSuppress(play, last, rank)) || null;
}

/** Generate representative combinations by rank so a 27-card hand needs no subset search. */
export function listCandidatePlays(hand, rank, last = null) {
  const plays = new Map();
  const wild = hand.filter((card) => isWild(card, rank));
  const natural = hand.filter((card) => !isWild(card, rank));
  const byRank = new Map();
  for (const card of natural) {
    if (!byRank.has(card.rank)) byRank.set(card.rank, []);
    byRank.get(card.rank).push(card);
  }

  function add(cards) {
    if (!cards.length) return;
    const seen = new Set(cards.map((card) => card.id ?? card));
    if (seen.size !== cards.length) return;
    for (const play of identifyGuanDanHand(cards, rank)) {
      if (last && !canSuppress(play, last, rank)) continue;
      const key = [play.type, play.primary, play.length, play.bombSize].join('|');
      const existing = plays.get(key);
      if (!existing || (existing.usesWild && !play.usesWild)) plays.set(key, play);
    }
  }

  function addPattern(pattern, suit = 0) {
    const picked = [];
    let needed = 0;
    for (const [r, count] of pattern) {
      const matching = (byRank.get(r) || []).filter((card) => !suit || card.suit === suit);
      const actual = matching.slice(0, count);
      if (r > 14 && actual.length !== count) return;
      needed += count - actual.length;
      if (needed > wild.length) return;
      picked.push(...actual);
    }
    const cards = [...picked, ...wild.slice(0, needed)];
    add(cards);
    if (!suit && pattern.length === 5 && needed === 0 && picked.every((card) => card.suit === picked[0].suit)) {
      // A straight can share ranks with a straight flush. Try forming the ordinary one too.
      const alt = picked.findIndex((card) => byRank.get(card.rank).some((other) => other.suit !== card.suit));
      if (alt >= 0) {
        picked[alt] = byRank.get(picked[alt].rank).find((card) => card.suit !== picked[alt].suit);
        add(picked);
      }
    }
  }

  add(hand);
  for (const card of wild) add([card]);
  const ranks = straightChainRanks();
  for (const r of [...ranks, 16, 17]) {
    const max = (byRank.get(r)?.length || 0) + (r <= 14 ? wild.length : 0);
    for (let n = 1; n <= max; n++) addPattern([[r, n]]);
  }
  addPattern([[16, 2], [17, 2]]);
  for (const trip of ranks) {
    for (const pair of [...ranks, 16, 17]) {
      if (trip !== pair) addPattern([[trip, 3], [pair, 2]]);
    }
  }
  const chain = [14, ...ranks];
  for (const [length, count] of [[2, 3], [3, 2], [5, 1]]) {
    for (let i = 0; i <= chain.length - length; i++) {
      const pattern = chain.slice(i, i + length).map((r) => [r, count]);
      addPattern(pattern);
      if (length === 5) {
        for (let suit = 1; suit <= 4; suit++) addPattern(pattern, suit);
      }
    }
  }
  return [...plays.values()];
}

/** Hint prefers the smallest legal response. On a free lead, suggest the lowest single. */
export function suggestGuanDanPlay(hand, rank, previous = null) {
  if (!previous) {
    const singles = hand.flatMap((card) => identifyGuanDanHand([card], rank));
    return singles.sort((a, b) => compareGuanDanHands(a, b, rank))[0] || null;
  }
  return listCandidatePlays(hand, rank, previous)
    .sort((a, b) => compareGuanDanHands(a, b, rank) || Number(a.usesWild) - Number(b.usesWild))[0] || null;
}

function scorePlay(hand, crush = false) {
  const size = hand.cards.length;
  const bomb = isBombLike(hand);
  if (crush) {
    const sequence = hand.type === HandType.CONSEC_PAIRS || hand.type === HandType.CONSEC_TRIPLES;
    return size * 10 + (bomb ? 50 : 0) + (sequence ? 30 : 0);
  }

  return Math.min(size, 5) * 3 - hand.primary
    - (bomb ? 100 : 0)
    - (hand.usesWild ? 40 : 0)
    - (hand.type === HandType.STRAIGHT_FLUSH ? 80 : 0);
}

/**
 * 逢人配组牌建议：优先同花顺/大炸，其次钢板木板
 * @param {import('./card.js').Card[]} cards
 * @param {number} currentRank
 */
export function suggestWildComposition(cards, currentRank) {
  const all = identifyGuanDanHand(cards, currentRank);
  const wildCount = (cards || []).filter((c) => isWild(c, currentRank)).length;
  if (!wildCount) {
    return { best: all[0] || null, all, priority: 'no_wild' };
  }
  const score = (h) => {
    if (!h) return -1;
    if (h.type === HandType.JOKER_BOMB) return 1000;
    if (h.type === HandType.STRAIGHT_FLUSH) return 900;
    if (h.type === HandType.BOMB) return 800 + (h.bombSize || 0) * 10;
    if (h.type === HandType.CONSEC_TRIPLES) return 700;
    if (h.type === HandType.CONSEC_PAIRS) return 600;
    if (h.type === HandType.TRIPLE_PAIR) return 500;
    if (h.type === HandType.SINGLE) return 10; // 避免
    return 100 + (h.type || 0);
  };
  const sorted = all.slice().sort((a, b) => score(b) - score(a));
  return { best: sorted[0] || null, all: sorted, priority: 'wild_optimal' };
}

// ─── 防通牌 / 合谋告警 ───

/**
 * @typedef {object} CollusionEvent
 * @property {string} type
 * @property {string} severity  info|warn|critical
 * @property {string} message
 * @property {object} [meta]
 */

/**
 * 服务端侧行为检测（纯函数，可累积 state）
 *
 * @param {object} state
 * @param {Array<{ playerId: string, ip?: string, geo?: string, seat?: number }>} state.players
 * @param {Array<{ from: string, to: string, type: string, meaningless?: boolean }>} [state.feedActions]
 * @param {Array<{ playerId: string, joinedAt: number }>} [state.joinLog]
 */
export function detectGuanDanCollusion(state = {}) {
  /** @type {CollusionEvent[]} */
  const alerts = [];
  const players = state.players || [];

  // 同 IP 多开
  const byIp = new Map();
  for (const p of players) {
    if (!p.ip) continue;
    if (!byIp.has(p.ip)) byIp.set(p.ip, []);
    byIp.get(p.ip).push(p);
  }
  for (const [ip, list] of byIp) {
    if (list.length >= 2) {
      alerts.push({
        type: 'same_ip_table',
        severity: list.length >= 3 ? 'critical' : 'warn',
        message: `同 IP 同桌 ${list.length} 人`,
        meta: { ip, playerIds: list.map((p) => p.playerId) },
      });
    }
  }

  // 同 geo 粗粒度（可选）
  const byGeo = new Map();
  for (const p of players) {
    if (!p.geo) continue;
    if (!byGeo.has(p.geo)) byGeo.set(p.geo, []);
    byGeo.get(p.geo).push(p);
  }
  for (const [geo, list] of byGeo) {
    if (list.length >= 3) {
      alerts.push({
        type: 'same_geo_cluster',
        severity: 'info',
        message: `同地区聚集 ${list.length} 人`,
        meta: { geo, playerIds: list.map((p) => p.playerId) },
      });
    }
  }

  // 无意义喂牌：固定 to 多次
  const feeds = state.feedActions || [];
  const feedCount = new Map();
  for (const f of feeds) {
    if (!f.meaningless) continue;
    const key = `${f.from}->${f.to}`;
    feedCount.set(key, (feedCount.get(key) || 0) + 1);
  }
  for (const [key, n] of feedCount) {
    if (n >= 3) {
      alerts.push({
        type: 'feed_cards',
        severity: n >= 5 ? 'critical' : 'warn',
        message: `频繁无意义喂牌 ${key} ×${n}`,
        meta: { key, count: n },
      });
    }
  }

  // 短间隔协同入座
  const joins = (state.joinLog || []).slice().sort((a, b) => a.joinedAt - b.joinedAt);
  for (let i = 1; i < joins.length; i++) {
    const dt = joins[i].joinedAt - joins[i - 1].joinedAt;
    if (dt >= 0 && dt < 3000) {
      alerts.push({
        type: 'sync_join',
        severity: 'warn',
        message: '短间隔协同入座',
        meta: {
          a: joins[i - 1].playerId,
          b: joins[i].playerId,
          dt,
        },
      });
    }
  }

  return {
    alerts,
    risk: alerts.some((a) => a.severity === 'critical')
      ? 'critical'
      : alerts.some((a) => a.severity === 'warn')
        ? 'warn'
        : alerts.length
          ? 'info'
          : 'clean',
  };
}
