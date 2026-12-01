/**
 * 斗地主房间逻辑（权威服）
 * 3 座：匹配 →（满 3 真人立刻 / 3s AI 补位）→ 叫分/出牌
 * 复用 packages/doudizhu-engine；AI/托管座走现有 AI helpers
 */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { teaRulesFromEnv, ddzRoomDef, ddzCapMultiple, ddzCarryCap } from '../../../packages/common/src/tea-rules.js';
import { computeDdzSettlementV2 } from '../../../packages/doudizhu-engine/src/settlement-v2.js';
import { timeoutAction, autoLastCard } from '../../../packages/doudizhu-engine/src/timeout-policy.js';

/** Product ≤3s AI fill (play9v3b / play9match3). Env MATCH_MS may lower further; never above 3000. */
export const MATCH_MS_DEFAULT = 3_000;
export const MATCH_MS_MAX = 3_000;
export function resolveMatchMs(env = process.env) {
  let raw = env?.MATCH_MS ?? env?.DDZ_MATCH_MS;
  // P0-06: central config (TEA_RULES_JSON match.maxWaitMs, clamped ≤3000) when no explicit env override
  if (raw == null || raw === '') {
    try { raw = teaRulesFromEnv(env).match.maxWaitMs; } catch (_) { raw = null; }
  }
  if (raw == null || raw === '') return MATCH_MS_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return MATCH_MS_DEFAULT;
  const ms = Math.floor(n);
  if (ms > MATCH_MS_MAX) {
    console.warn(`[ddz] MATCH_MS=${ms} capped to ${MATCH_MS_MAX} (play9match3 ≤3s)`);
    return MATCH_MS_MAX;
  }
  return Math.max(500, ms);
}
export const MATCH_MS = resolveMatchMs();
/** play9fin1b: friend/dual tables wait longer so 2nd human can join before AI fill */
export const FRIEND_MATCH_MS = 30_000;
export const DUAL_MIN_HUMANS = 2;
/** Human-like AI think window (play9v3h). Room enables; unit tests keep 0 = sync. */
export const AI_THINK_MS_MIN = 800;
export const AI_THINK_MS_MAX = 2000;
export function aiThinkDelayMs(random = Math.random) {
  const span = AI_THINK_MS_MAX - AI_THINK_MS_MIN;
  return AI_THINK_MS_MIN + Math.floor(random() * (span + 1));
}

/** Empty matching rooms dispose after this (not the 3s match-to-deal clock). */
export const EMPTY_ROOM_MS = 45_000;
/** New humans need ≥ this much match window left; else reject so joinOrCreate opens fresh (only near expiry). */
export const FRESH_JOIN_MIN_REMAIN_MS = 1_000;
/** P0-05: reconnect windows now come from central tea-rules (defaults 30s / 60s = previous constants). */
const _RULES0 = teaRulesFromEnv();
export const TRUSTEE_MS = _RULES0.reconnect.trusteeAfterMs;
export const FORFEIT_MS = _RULES0.reconnect.forfeitAfterMs;

const AI_NAMES = ['茶友A', '茶友B', '茶友C'];

// Gold rooms come from central tea-rules (底分 10/50/200/1000, Ed 定); stake = 底分, 1 score point = 1 base.
const _DR = _RULES0.ddz.rooms;
export const ROOMS_META = {
  novice: { stake: _DR.novice.base, unit: 1, baseRoomScore: 1 },
  classic: { stake: _DR.classic.base, unit: 1, baseRoomScore: 1 },
  mid: { stake: _DR.mid.base, unit: 1, baseRoomScore: 1 },
  high: { stake: _DR.high.base, unit: 1, baseRoomScore: 1 },
  friend: { stake: _DR.friend.base, unit: 1, baseRoomScore: 1 },
  c_micro: { stake: 0.5, unit: 1, baseRoomScore: 1 },
  c_std: { stake: 2, unit: 1, baseRoomScore: 2 },
  c_high: { stake: 10, unit: 1, baseRoomScore: 5 },
};

let engineMod = null;
let aiMod = null;
let rulesMod = null;

async function loadEngine() {
  if (engineMod && aiMod) return;
  const root = path.resolve(__dirname, '../../../packages/doudizhu-engine/src');
  engineMod = await import(pathToFileURL(path.join(root, 'engine.js')).href);
  aiMod = await import(pathToFileURL(path.join(root, 'ai.js')).href);
  rulesMod = await import(pathToFileURL(path.join(root, 'rules.js')).href);
}

/** Carry (携带筹码) for 积分最小化. null = unknown/unbounded. TODO(wallet): read authoritative balance. */
export function sanitizeCarry(v) {
  if (v == null || v === '') return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

let _rid = 1;
function newId() {
  return `cddz_${Date.now()}_${_rid++}`;
}

function rot(i, me) {
  if (me < 0 || i == null || i < 0) return i;
  return (i - me + 3) % 3;
}

function rotArr(arr, me) {
  if (!arr || me < 0) return arr;
  return [arr[me], arr[(me + 1) % 3], arr[(me + 2) % 3]];
}

export class DdzTable {
  constructor(opts = {}) {
    this.id = newId();
    this.roomKey = opts.roomKey || 'novice';
    this.currency = opts.currency || 'ingot';
    this.now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    this.matchMs = opts.matchMs ?? (
      (opts.roomKey === 'friend' || String(opts.roomKey || '').startsWith('dual_'))
        ? FRIEND_MATCH_MS
        : MATCH_MS
    );
    /** play9fin1b: friend/dual rooms wait for ≥2 humans before AI fill (unless forced) */
    this.minHumansBeforeAi = opts.minHumansBeforeAi ?? (
      (opts.roomKey === 'friend' || String(opts.roomKey || '').startsWith('dual_'))
        ? DUAL_MIN_HUMANS
        : 1
    );
    /** 0 = sync driveAi (tests); >0 = one PLAY action then room schedules continue */
    this.aiThinkMs = opts.aiThinkMs ?? 0;
    this._aiNeedsContinue = false;
    this.onAiContinue = typeof opts.onAiContinue === 'function' ? opts.onAiContinue : null;
    /** P0 central rules (server-authoritative timers / caps / all-pass policy). */
    this.rules = opts.rules || teaRulesFromEnv();
    const goldDef = this.rules.ddz.rooms[this.roomKey];
    const meta = goldDef ? { stake: goldDef.base, baseRoomScore: 1 } : (ROOMS_META[this.roomKey] || ROOMS_META.novice);
    this.stake = meta.stake;
    this.baseRoomScore = meta.baseRoomScore;
    this.carryCap = goldDef ? ddzCarryCap(this.rules, this.roomKey) : null;
    this.engine = null;
    this.phase = 'match';
    // Do not start the 3s match-to-deal clock on empty create — clients must not see a dying empty-room clock.
    this.matchEndsAt = 0;
    this.seats = [null, null, null];
    this.names = ['空位', '空位', '空位'];
    this.humanIndex = 0;
    this.forfeitScores = null;
    this.settledReason = null;
    this.walletHook = null;
    this.turnKey = null;
    this.turnDeadline = 0;
    this.turnSeconds = 0;
    this.settleV2 = null;
    this.ready = this._boot(opts);
  }

  async _boot(opts) {
    await loadEngine();
    if (opts.humanUid && opts.match !== true && opts.autoDeal !== false) {
      this.occupy(opts.humanUid, opts.humanName || '茶馆');
      // Immediate local/autoDeal path — not a wall-clock match wait.
      this.matchEndsAt = 0;
      await this.completeMatch();
    }
  }

  async ensureReady() {
    await this.ready;
  }

  get humanCount() {
    return this.seats.filter((s) => s && s.kind === 'human').length;
  }

  _syncNames() {
    this.names = this.seats.map((s) => {
      if (!s) return this.phase === 'match' ? '匹配中' : '空位';
      return s.name;
    });
  }

  seatOf(uid) {
    if (uid == null) return -1;
    const id = String(uid);
    return this.seats.findIndex((s) => s && s.kind === 'human' && String(s.uid) === id);
  }

  /** Restart the 3s match window (any new human seat during match). */
  resetMatchWindow() {
    if (this.phase !== 'match') return false;
    this.matchEndsAt = this.now() + this.matchMs;
    return true;
  }

  /** Clear match clock (empty room / all humans left). */
  clearMatchWindow() {
    this.matchEndsAt = 0;
  }

  remainingMatchMs() {
    if (!this.matchEndsAt) return 0;
    return this.matchEndsAt - this.now();
  }

  /**
   * Empty rooms always accept. Rooms with ≥1 human only accept if remaining ≥ FRESH_JOIN_MIN_REMAIN_MS
   * so a new joiner is not handed a nearly-expired overlay (e.g. 1s).
   */
  canAcceptNewHuman() {
    if (this.phase !== 'match') return false;
    if (this.humanCount === 0) return true;
    return this.remainingMatchMs() >= FRESH_JOIN_MIN_REMAIN_MS;
  }

  /** 新手场携带上限（entryMax）：输赢不超过携带，携带不超过上限；未知携带按上限算。 */
  _clampCarry(c) {
    if (this.carryCap == null) return c;
    return c == null ? this.carryCap : Math.min(c, this.carryCap);
  }

  occupy(uid, name, carry) {
    const existing = this.seatOf(uid);
    if (existing >= 0) {
      this.seats[existing].connected = true;
      if (carry != null) this.seats[existing].carry = this._clampCarry(sanitizeCarry(carry));
      // play9fin3a: preserve voluntary fullTrustee across re-occupy
      if (!this.seats[existing].fullTrustee) {
        this.seats[existing].trustee = false;
      }
      this.seats[existing].disconnectedAt = null;
      if (name) this.seats[existing].name = name;
      this._syncNames();
      return existing;
    }
    if (this.phase !== 'match') return -1;
    const seat = this.seats.findIndex((s) => !s);
    if (seat < 0) return -1;
    this.seats[seat] = {
      uid: String(uid),
      name: name || '茶馆',
      kind: 'human',
      connected: true,
      trustee: false,
      fullTrustee: false,
      timeoutTrustee: false,
      disconnectedAt: null,
      carry: this._clampCarry(sanitizeCarry(carry)),
      timeoutStreak: 0,
    };
    // Every new human seat during match: full MATCH_MS from now (reconnect path above skips this).
    if (this.humanCount === 1) this.humanIndex = seat;
    this.resetMatchWindow();
    this._syncNames();
    return seat;
  }

  freeSeat(uidOrSeat) {
    const seat = typeof uidOrSeat === 'number' ? uidOrSeat : this.seatOf(uidOrSeat);
    if (seat < 0 || !this.seats[seat]) return;
    this.seats[seat] = null;
    this._syncNames();
    const first = this.seats.findIndex((s) => s && s.kind === 'human');
    this.humanIndex = first >= 0 ? first : 0;
  }

  reconnect(uid, name) {
    const seat = this.seatOf(uid);
    if (seat >= 0) {
      this.seats[seat].connected = true;
      this.seats[seat].disconnectedAt = null;
      // play9fin3a: soft (disconnect) trustee clears; voluntary fullTrustee persists + keeps auto-play
      if (this.seats[seat].fullTrustee) {
        this.seats[seat].trustee = true;
      } else {
        this.seats[seat].trustee = false;
      }
      if (name) this.seats[seat].name = name;
      this._syncNames();
      return seat;
    }
    return this.occupy(uid, name);
  }

  disconnect(uid) {
    const seat = this.seatOf(uid);
    if (seat < 0) return -1;
    if (this.phase === 'match') {
      this.freeSeat(seat);
      return -1;
    }
    this.seats[seat].connected = false;
    this.seats[seat].disconnectedAt = this.now();
    return seat;
  }

  /**
   * Soft trustee after disconnect timeout — AI plays while seat is gone.
   * Does NOT set fullTrustee (voluntary flag); reconnect clears soft trustee.
   */
  applyTrustee(uidOrSeat) {
    const seat = typeof uidOrSeat === 'number' ? uidOrSeat : this.seatOf(uidOrSeat);
    if (seat < 0 || !this.seats[seat]) return;
    this.seats[seat].trustee = true;
    this.seats[seat].connected = false;
    this.driveAi();
  }

  /**
   * play9fin3a — voluntary full trustee (server-authoritative).
   * Client must NOT locally auto-play online; Colyseus driveAi acts the seat.
   * Survives reconnect while fullTrustee remains true.
   */
  setFullTrustee(uidOrSeat, on = true) {
    const seat = typeof uidOrSeat === 'number' ? uidOrSeat : this.seatOf(uidOrSeat);
    if (seat < 0 || !this.seats[seat]) return false;
    const s = this.seats[seat];
    if (s.kind !== 'human') return false;
    const want = !!on;
    s.fullTrustee = want;
    s.trustee = want;
    if (!want) { s.timeoutTrustee = false; s.timeoutStreak = 0; }
    // Stay connected: voluntary trustee is not a disconnect soft-park
    if (want) s.connected = true;
    if (want) this.driveAi();
    return true;
  }

  isWaitingHuman(seat) {
    const s = this.seats[seat];
    return Boolean(s && s.kind === 'human' && s.connected && !s.trustee);
  }

  _fillAi() {
    let n = 0;
    for (let i = 0; i < 3; i++) {
      if (!this.seats[i]) {
        this.seats[i] = {
          uid: `ai:${i}`,
          name: AI_NAMES[n++] || `茶友${i}`,
          kind: 'ai',
          connected: false,
          trustee: true,
          fullTrustee: false,
          disconnectedAt: null,
          carry: this._clampCarry(this.rules?.ddz?.aiCarry > 0 ? this.rules.ddz.aiCarry : null),
        };
      }
    }
    this._syncNames();
  }

  async onMatchTimeout() {
    return this.completeMatch();
  }

  async completeMatch() {
    if (this.phase !== 'match') return this.phase;
    const remaining = this.remainingMatchMs();
    const need = this.minHumansBeforeAi || 1;
    const humans = this.humanCount;
    // Wait for partner on friend/dual until timeout; once ≥need humans (or 3), may deal.
    if (remaining > 0 && humans < 3 && humans < need) {
      console.log('[ddz] deal blocked waiting dual remaining=', remaining, 'humans=', humans);
      return this.phase;
    }
    if (remaining > 0 && humans < 3 && humans >= need) {
      // 2 humans ready — fill one AI and deal now (play9fin1b)
      console.log('[ddz] dual ready humans=', humans, 'deal now');
    } else if (remaining > 0 && humans < 3) {
      console.log('[ddz] deal blocked remaining=', remaining);
      return this.phase;
    }
    this._fillAi();
    await this.deal();
    return this.phase;
  }

  async deal() {
    await loadEngine();
    this.forfeitScores = null;
    this.settledReason = null;
    this.settleV2 = null;
    this.engine = new engineMod.DoudizhuEngine({
      playerNames: this.names.slice(),
      humanIndex: this.humanIndex,
      baseRoomScore: this.baseRoomScore,
      allPassPolicy: this.rules.ddz.allPassPolicy,
      maxRedeals: this.rules.ddz.maxRedeals,
      allPassFinal: this.rules.ddz.allPassFinal,
    });
    this.engine.startGame();
    this.phase = this.engine.phase || 'bid';
    this.driveAi();
    this._syncPhase();
  }

  _syncPhase() {
    if (this.forfeitScores) {
      this.phase = 'settle';
      return;
    }
    if (!this.engine) {
      this.phase = 'match';
      return;
    }
    this.phase = this.engine.phase === 'deal' ? 'bid' : this.engine.phase;
  }

  goldScores(engineScores) {
    const br = this.baseRoomScore || 1;
    return (engineScores || [0, 0, 0]).map((s) => (Number(s) || 0) / br * this.stake);
  }

  needsAiAct() {
    const eng = this.engine;
    if (!eng || this.forfeitScores) return false;
    if (eng.phase === engineMod.Phase.BID) return !this.isWaitingHuman(eng.bidTurn);
    if (eng.phase === engineMod.Phase.PLAY) return !this.isWaitingHuman(eng.currentPlayer);
    return false;
  }

  driveAi() {
    const eng = this.engine;
    if (!eng || !aiMod || this.forfeitScores) return;
    this._aiNeedsContinue = false;
    let guard = 0;
    while (guard++ < 200) {
      if (eng.phase === engineMod.Phase.SETTLE) {
        this._syncPhase();
        return;
      }
      if (eng.phase === engineMod.Phase.BID) {
        if (this.isWaitingHuman(eng.bidTurn)) return;
        const score = this.seats[eng.bidTurn]?.kind === 'human'
          ? 0
          : aiMod.decideBid(eng.hands[eng.bidTurn], eng.currentBid);
        eng.bid(eng.bidTurn, score);
        // Human-like: if think enabled, pause between AI bids too
        if (this.aiThinkMs > 0 && !this.isWaitingHuman(eng.bidTurn) && eng.phase === engineMod.Phase.BID) {
          this._aiNeedsContinue = true;
          this._syncPhase();
          return;
        }
        continue;
      }
      if (eng.phase === engineMod.Phase.PLAY) {
        const seat = eng.currentPlayer;
        if (this.isWaitingHuman(seat)) {
          // P0-04: 剩最后 1 张且合法 → 系统自动出
          if (this.rules.ddz.autoPlayLastCard && eng.hands[seat].length === 1) {
            const prevH = eng.lastPlay && eng.lastPlay.player !== seat ? eng.lastPlay.hand : null;
            const auto = autoLastCard({ hand: eng.hands[seat], prevHand: prevH, parseHand: rulesMod?.parseHand, canBeat: rulesMod?.canBeat });
            if (auto) { eng.play(seat, auto.cards); this.lastAuto = { seat, kind: 'last_card' }; continue; }
          }
          return;
        }
        const prev =
          eng.lastPlay && eng.lastPlay.player !== seat ? eng.lastPlay.hand : null;
        const humanTrustee = this.seats[seat]?.kind === 'human';
        const decision = humanTrustee
          ? timeoutAction({
            phase: 'play', hand: eng.hands[seat], mustFollow: Boolean(prev),
            prevHand: prev, parseHand: rulesMod?.parseHand, canBeat: rulesMod?.canBeat,
          })
          : aiMod.decidePlay({
          hand: eng.hands[seat],
          prevHand: prev,
          isLandlord: eng.landlordIndex === seat,
          myIndex: seat,
          landlordIndex: eng.landlordIndex,
          handCounts: eng.hands.map((h) => h.length),
          prevPlayer: eng.lastPlay?.player,
        });
        if (!decision?.cards?.length) {
          if (prev) eng.pass(seat);
          else {
            const sorted = eng.hands[seat].slice().sort((a, b) => a.rank - b.rank);
            eng.play(seat, [sorted[0]]);
          }
        } else {
          eng.play(seat, decision.cards);
        }
        // One PLAY action then defer when human-like think is on
        if (this.aiThinkMs > 0) {
          this._syncPhase();
          if (this.needsAiAct()) this._aiNeedsContinue = true;
          return;
        }
        continue;
      }
      return;
    }
    this._syncPhase();
  }

  /** P0-02: server-authoritative settlement v2 (倍数明细 + 封顶 + 积分最小化). */
  _settleV2() {
    const eng = this.engine;
    if (!eng?.settlement || this.forfeitScores) return null;
    if (this.settleV2) return this.settleV2;
    const st = eng.settlement;
    if (st.draw) {
      this.settleV2 = { version: 2, draw: true, reason: st.reason, deltas: [0, 0, 0], items: [], untriggered: [], formulas: ['', '', ''], roomBase: this.stake };
      return this.settleV2;
    }
    const rockets = eng.rocketCount || 0;
    this.settleV2 = computeDdzSettlementV2({
      landlord: eng.landlordIndex,
      landlordWin: st.winnerIndex === eng.landlordIndex,
      roomBase: this.stake,
      bid: eng.baseScore || 1,
      bombs: Math.max(0, (eng.bombCount || 0) - rockets),
      rockets,
      spring: eng.springKind === 'spring',
      antiSpring: eng.springKind === 'antiSpring',
      capMultiple: ddzCapMultiple(this.rules, this.roomKey),
      carry: this.seats.map((x) => (x && x.carry != null ? x.carry : null)),
    });
    return this.settleV2;
  }

  _scoresForPublic() {
    if (this.forfeitScores) return this.forfeitScores.slice();
    const eng = this.engine;
    if (!eng?.settlement) return null;
    const v2 = this._settleV2();
    if (v2) return v2.deltas.slice();
    const s = eng.settlement;
    let raw = null;
    if (Array.isArray(s.scores)) raw = s.scores;
    else if (s.playerScores) raw = s.playerScores;
    else if (s.deltas) raw = s.deltas;
    if (!raw) return null;
    return this.goldScores(raw);
  }

  publicState(uid) {
    const me = this.seatOf(uid);
    const names = this.names.slice();
    const seats = this.seats.map((s, i) => {
      if (!s) return { empty: true, name: names[i], kind: null, connected: false, trustee: false, fullTrustee: false };
      return {
        name: s.name,
        kind: s.kind,
        connected: !!s.connected,
        trustee: !!s.trustee,
        fullTrustee: !!s.fullTrustee,
        empty: false,
      };
    });

    if (this.phase === 'match' || !this.engine) {
      return {
        id: this.id,
        roomKey: this.roomKey,
        currency: this.currency,
        stake: this.stake,
        phase: 'match',
        matchEndsAt: this.matchEndsAt,
        humanCount: this.humanCount,
        names: rotArr(names, me < 0 ? 0 : me) || names,
        seats: rotArr(seats, me < 0 ? 0 : me) || seats,
        myHand: [],
        status: '匹配中，超时 AI 补位',
        matchMs: this.matchMs || MATCH_MS,
        humanIndex: 0,
        backend: 'colyseus',
      };
    }

    const eng = this.engine;
    const st = eng.getState();
    this._syncPhase();
    const scores = this._scoresForPublic();
    let status = '准备';
    if (this.phase === 'bid' || st.phase === 'bid') {
      status = `叫分中 · 轮到 ${names[st.bidTurn]}`;
    } else if (this.phase === 'play' || st.phase === 'play') {
      status = `出牌中 · 轮到 ${names[st.currentPlayer]}`;
    } else if (this.phase === 'settle' || st.phase === 'settle') {
      if (this.settledReason === 'forfeit') {
        const q = this.seats.findIndex((_, i) => this.forfeitScores && this.forfeitScores[i] < 0);
        status = `结算 · ${q >= 0 ? names[q] : '中途退出'} 认负`;
      } else {
        const w = st.settlement?.winnerIndex ?? -1;
        status = `结算 · ${w >= 0 ? names[w] : '结束'}`;
      }
    }

    const lastPlay = st.lastPlay
      ? {
          player: rot(st.lastPlay.player, me),
          cards: st.lastPlay.hand?.cards || st.lastPlay.cards || [],
          type: st.lastPlay.hand?.type || st.lastPlay.type || null,
        }
      : null;

    const viewMe = me < 0 ? -1 : 0;
    const isMyTurn = me >= 0 && (
      (st.phase === 'bid' && st.bidTurn === me)
      || (st.phase === 'play' && st.currentPlayer === me)
    );
    const canPass = st.phase === 'play'
      && me >= 0
      && st.currentPlayer === me
      && st.lastPlay
      && st.lastPlay.player !== me;

    return {
      id: this.id,
      roomKey: this.roomKey,
      currency: this.currency,
      stake: this.stake,
      phase: this.phase,
      matchEndsAt: this.matchEndsAt,
      humanCount: this.humanCount,
      landlord: rot(st.landlordIndex, me),
      currentBid: st.currentBid,
      bidTurn: rot(st.bidTurn, me),
      bidScores: rotArr(st.bidScores, me),
      currentPlayer: rot(st.currentPlayer, me),
      multiplier: st.multiplier,
      bombCount: st.bombCount,
      handsCount: rotArr(st.handCounts, me),
      myHand: me >= 0 ? st.hands[me] : [],
      bottom: st.bottomRevealed ? st.bottomCards : null,
      lastPlay,
      names: rotArr(names, me < 0 ? 0 : me),
      seats: rotArr(seats, me < 0 ? 0 : me),
      humanIndex: viewMe < 0 ? 0 : 0,
      winner: st.settlement?.winnerIndex != null ? rot(st.settlement.winnerIndex, me) : null,
      spring: st.spring,
      scores: scores ? rotArr(scores, me < 0 ? 0 : me) : null,
      humanScore: scores && me >= 0 ? scores[me] : (scores ? scores[0] : null),
      settlement: st.settlement || (this.forfeitScores ? { scores: this.forfeitScores, reason: 'forfeit' } : null),
      status,
      isHumanTurn: isMyTurn && this.isWaitingHuman(me),
      canPass,
      // play9fin3a: client syncs UI from server; forbid pure client auto-play online
      myTrustee: me >= 0 ? !!this.seats[me]?.trustee : false,
      myFullTrustee: me >= 0 ? !!this.seats[me]?.fullTrustee : false,
      myTimeoutTrustee: me >= 0 ? !!this.seats[me]?.timeoutTrustee : false,
      myTimeoutStreak: me >= 0 ? (this.seats[me]?.timeoutStreak || 0) : 0,
      // ── P0-01/04/05: authoritative snapshot for reconnect restore ──
      bidStarter: rot(st.bidStarter, me),
      redealCount: st.redealCount || 0,
      baseScore: st.baseScore || st.currentBid || 0,
      rocketCount: st.rocketCount || 0,
      springKind: st.springKind || null,
      turn: (() => {
        const t = this.syncTurnClock();
        return t ? { seat: rot(t.seat, me), kind: t.kind, seconds: t.seconds, deadline: t.deadline } : null;
      })(),
      serverNow: this.now(),
      offlineSeats: rotArr(this.seats.map((x) => Boolean(x && x.kind === 'human' && !x.connected)), me < 0 ? 0 : me),
      cardCounter: me >= 0 ? this.cardCounterFor(me) : null,
      // P0-05: 记牌器/出牌历史在断线重连后可完整恢复
      playedCards: Array.isArray(st.playedCards) ? st.playedCards.slice() : ((this.engine?.playedByPlayer || []).flat()),
      lastAuto: this.lastAuto ? { seat: rot(this.lastAuto.seat, me), kind: this.lastAuto.kind } : null,
      rules: {
        bidSeconds: this.rules.ddz.bidSeconds,
        playSeconds: this.rules.ddz.playSeconds,
        capMultiple: ddzCapMultiple(this.rules, this.roomKey),
        timeoutsToTrustee: this.rules.ddz.timeoutsToTrustee,
        leadSeconds: this.rules.ddz.leadSeconds,
        allPassPolicy: this.rules.ddz.allPassPolicy,
        trusteeAfterMs: this.rules.reconnect.trusteeAfterMs,
        bannerSeconds: this.rules.reconnect.bannerSeconds,
        forfeitAfterMs: this.rules.reconnect.forfeitAfterMs,
      },
      settleV2: (() => {
        const v = this._settleV2();
        if (!v) return null;
        return { ...v, deltas: rotArr(v.deltas, me < 0 ? 0 : me), shares: v.shares ? rotArr(v.shares, me < 0 ? 0 : me) : null, formulas: rotArr(v.formulas, me < 0 ? 0 : me), carryLimited: v.carryLimited ? rotArr(v.carryLimited, me < 0 ? 0 : me) : null, farmerDoubles: v.farmerDoubles ? rotArr(v.farmerDoubles, me < 0 ? 0 : me) : null, carry: v.carry ? rotArr(v.carry, me < 0 ? 0 : me) : null, landlordIndex: v.landlordIndex != null ? rot(v.landlordIndex, me) : null };
      })(),
      backend: 'colyseus',
    };
  }

  /**
   * P0-04 · current turn identity + server deadline. A new key (phase:seat:counter) restarts the clock.
   * Seconds from central rules: bidSeconds / leadSeconds / playSeconds.
   */
  syncTurnClock() {
    const eng = this.engine;
    if (!eng || this.phase === 'match' || this.phase === 'settle' || this.forfeitScores) {
      this.turnKey = null; this.turnDeadline = 0; this.turnSeconds = 0;
      return null;
    }
    const st = eng.getState();
    let seat = -1; let secs = 0; let kind = '';
    if (st.phase === 'bid') { seat = st.bidTurn; secs = this.rules.ddz.bidSeconds; kind = 'bid'; }
    else if (st.phase === 'play') {
      seat = st.currentPlayer;
      const lead = !st.lastPlay || st.lastPlay.player === seat;
      secs = lead ? this.rules.ddz.leadSeconds : this.rules.ddz.playSeconds;
      kind = lead ? 'lead' : 'follow';
    }
    if (seat < 0) return null;
    const played = (st.turnPlayCount || []).reduce((a, b) => a + b, 0);
    const key = `${st.phase}:${seat}:${(st.bidScores || []).join('')}:${played}:${st.passCount || 0}:${st.redealCount || 0}`;
    if (key !== this.turnKey) {
      this.turnKey = key;
      this.turnSeconds = secs;
      this.turnDeadline = this.now() + secs * 1000;
      this.turnKind = kind;
      this.turnSeat = seat;
    }
    return { key: this.turnKey, seat, deadline: this.turnDeadline, seconds: this.turnSeconds, kind: this.turnKind };
  }

  /** P0-04 · server timeout: 叫分→不叫；首出→最小单；跟牌→不出；随后进入托管（可一键取消）。 */
  onTurnTimeout(expectedKey) {
    const eng = this.engine;
    if (!eng || this.forfeitScores || expectedKey !== this.turnKey) return false;
    const st = eng.getState();
    const seat = this.turnSeat;
    if (!this.isWaitingHuman(seat)) return false;
    const mustFollow = st.phase === 'play' && st.lastPlay && st.lastPlay.player !== seat;
    const act = timeoutAction({
      phase: st.phase, hand: eng.hands[seat], mustFollow: Boolean(mustFollow),
      prevHand: mustFollow ? eng.lastPlay.hand : null,
      parseHand: rulesMod?.parseHand, canBeat: rulesMod?.canBeat,
    });
    if (!act) return false;
    if (act.kind === 'bid') eng.bid(seat, 0);
    else if (act.kind === 'pass') eng.pass(seat);
    else if (act.kind === 'play') eng.play(seat, act.cards);
    this.lastAuto = { seat, kind: `timeout_${act.kind}` };
    const sObj = this.seats[seat];
    if (sObj) sObj.timeoutStreak = (sObj.timeoutStreak || 0) + 1;
    // Ed: 连续 N 次超时（默认 2）才托管；第 1 次只自动出牌/不叫/不出
    if (this.rules.ddz.trusteeOnTimeout && sObj && sObj.timeoutStreak >= this.rules.ddz.timeoutsToTrustee) {
      this.seats[seat].trustee = true;
      this.seats[seat].fullTrustee = true;
      this.seats[seat].timeoutTrustee = true;
    }
    this.driveAi();
    this._syncPhase();
    return true;
  }

  /** P0-05 · 记牌器数据（剩余未见牌，按点数）— 从当前玩家视角，断线重连可完整恢复。 */
  cardCounterFor(seat) {
    const eng = this.engine;
    if (!eng || seat < 0) return null;
    const counts = {};
    for (let r = 3; r <= 17; r++) counts[r] = r >= 16 ? 1 : 4;
    const seen = [...(eng.hands[seat] || []), ...((eng.playedByPlayer || []).flat())];
    for (const c of seen) if (counts[c.rank] != null) counts[c.rank] -= 1;
    return counts;
  }

  bid(uid, score) {
    const seat = this.seatOf(uid);
    if (seat < 0) throw new Error('仅本人可操作');
    if (this.seats[seat]) this.seats[seat].timeoutStreak = 0;
    if (!this.engine) throw new Error('尚未开局');
    const ok = this.engine.bid(seat, Number(score) || 0);
    if (!ok) throw new Error('叫分无效');
    this.driveAi();
    this._syncPhase();
  }

  play(uid, cardIds) {
    const seat = this.seatOf(uid);
    if (seat < 0) throw new Error('仅本人可操作');
    if (this.seats[seat]) this.seats[seat].timeoutStreak = 0;
    if (!this.engine) throw new Error('尚未开局');
    const hand = this.engine.hands[seat];
    const cards = cardIds.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
    if (cards.length !== cardIds.length) throw new Error('手牌不匹配');
    const res = this.engine.play(seat, cards);
    if (!res?.ok) throw new Error(res?.reason || '出牌失败');
    this.driveAi();
    this._syncPhase();
  }

  pass(uid) {
    const seat = this.seatOf(uid);
    if (seat < 0) throw new Error('仅本人可操作');
    if (this.seats[seat]) this.seats[seat].timeoutStreak = 0;
    if (!this.engine) throw new Error('尚未开局');
    const ok = this.engine.pass(seat);
    if (!ok) throw new Error('不能不出');
    this.driveAi();
    this._syncPhase();
  }

  hint(uid) {
    const seat = this.seatOf(uid);
    if (seat < 0 || !this.engine) return [];
    const eng = this.engine;
    const prev =
      eng.lastPlay && eng.lastPlay.player !== seat ? eng.lastPlay.hand : null;
    if (rulesMod?.getHint) {
      const h = rulesMod.getHint(eng.hands[seat], prev);
      return h?.cards || [];
    }
    const d = aiMod.decidePlay({
      hand: eng.hands[seat],
      prevHand: prev,
      isLandlord: eng.landlordIndex === seat,
      myIndex: seat,
      landlordIndex: eng.landlordIndex,
      handCounts: eng.hands.map((h) => h.length),
    });
    return d?.cards || [];
  }

  forfeit(uid) {
    const seat = this.seatOf(uid);
    if (seat < 0) return null;
    if (this.phase === 'match') {
      this.freeSeat(seat);
      return null;
    }
    if (this.phase === 'settle' && this.forfeitScores) return this.forfeitScores;
    const scores = [0, 0, 0];
    scores[seat] = -this.stake;
    const share = this.stake / 2;
    for (let i = 0; i < 3; i++) {
      if (i !== seat) scores[i] = share;
    }
    this.forfeitScores = scores;
    this.settledReason = 'forfeit';
    this.phase = 'settle';
    return scores;
  }

  async maybePostWallet() {
    const scores = this._scoresForPublic();
    if (!scores) {
      this.walletHook = { ok: false, reason: 'no_scores' };
      return this.walletHook;
    }
    const participants = this.seats.map((s, i) => (s && s.uid) || `seat:${i}`);
    this.walletHook = await postShadowSettlement({
      scores,
      participants,
      roomId: this.id,
      stake: this.stake,
    });
    return this.walletHook;
  }
}

/**
 * Best-effort HTTP hook to wallet/ops applySettlementIntent.
 * Missing WALLET_URL / OPS_URL → scores still live in the room snapshot.
 */
export async function postShadowSettlement({ scores, participants, roomId, stake }) {
  const base = String(process.env.WALLET_URL || process.env.OPS_URL || '').replace(/\/+$/, '');
  if (!base) {
    return { ok: false, reason: 'wallet_url_missing' };
  }
  const intent = {
    scores,
    idempotencyKey: `ddz:${roomId}:settle`,
    roomId,
    stake,
  };
  try {
    const res = await fetch(`${base}/wallet/settlement`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ settlementIntent: intent, participants }),
    });
    const text = await res.text();
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text.slice(0, 200) }; }
    if (!res.ok || body.ok === false) {
      return { ok: false, reason: body.reason || `http_${res.status}` };
    }
    return { ok: true, body };
  } catch (e) {
    return { ok: false, reason: 'wallet_http_failed', detail: e.message || String(e) };
  }
}
