import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBid, createBiddingState, nextSeat } from '../src/bidding.js';
import { computeDdzSettlementV2, allocateCapped } from '../src/settlement-v2.js';
import { timeoutAction, autoLastCard, smallestSingle } from '../src/timeout-policy.js';
import { DoudizhuEngine, Phase } from '../src/engine.js';
import { createDeck } from '../src/card.js';
import { parseHand, canBeat } from '../src/rules.js';

function run(starter, scores, opts = {}) {
  let st = createBiddingState({ starter, ...opts });
  let seat = starter;
  for (const s of scores) {
    const r = applyBid(st, seat, s);
    assert.equal(r.ok, true, `bid ${s} by ${seat}`);
    st = r.state;
    if (st.finished) break;
    seat = nextSeat(seat);
  }
  return st;
}

// ── P0-01 叫分 4 种序列 ──
test('P0-01 seq A: 1 → 2 → pass → highest (2) wins', () => {
  const st = run(0, [1, 2, 0]);
  assert.deepEqual([st.finished, st.landlordIndex, st.baseScore, st.reason], [true, 1, 2, 'highest_bid']);
});
test('P0-01 seq B: 叫 3 立定 (second bidder)', () => {
  const st = run(2, [1, 3]);
  assert.deepEqual([st.finished, st.landlordIndex, st.baseScore, st.reason, st.actionCount], [true, 0, 3, 'bid_3', 2]);
});
test('P0-01 seq C: 全不叫 → 首叫者 1 分地主 (default policy)', () => {
  const st = run(1, [0, 0, 0]);
  assert.deepEqual([st.landlordIndex, st.baseScore, st.reason], [1, 1, 'all_pass_starter_landlord']);
});
test('P0-01 seq D: 全不叫 → 重发 (redeal policy); must bid higher; 逆时针 order', () => {
  const st = run(2, [0, 0, 0], { allPassPolicy: 'redeal' });
  assert.deepEqual([st.landlordIndex, st.reason], [-1, 'all_pass_redeal']);
  const s1 = applyBid(createBiddingState({ starter: 0 }), 0, 2).state;
  assert.equal(s1.turn, 1, 'next seat is (seat+1)%3');
  assert.equal(applyBid(s1, 1, 1).ok, false, 'cannot bid lower/equal');
});
test('P0-01 engine (Ed): 全不叫 → 重发 2 次 → 第 3 副仍全不叫 → 首叫者 1 分当地主', () => {
  const e = new DoudizhuEngine({ allPassPolicy: 'redeal', maxRedeals: 2 });
  e.startGame({ bidStarter: 0 });
  let redeals = 0;
  e.on((ev) => { if (ev === 'redeal') redeals += 1; });
  for (let round = 0; round < 2; round++) {
    assert.equal(e.phase, Phase.BID);
    for (let k = 0; k < 3; k++) e.bid(e.bidTurn, 0);
  }
  assert.equal(redeals, 2);
  assert.equal(e.phase, Phase.BID, 'third deal still bidding');
  const starter = e.bidStarter;
  for (let k = 0; k < 3; k++) e.bid(e.bidTurn, 0);
  assert.equal(e.phase, Phase.PLAY);
  assert.equal(e.landlordIndex, starter);
  assert.equal(e.baseScore, 1);
});
test('P0-01 engine: maxRedeals=1 → 连续 2 次全不叫即首叫者地主', () => {
  const e = new DoudizhuEngine({ allPassPolicy: 'redeal', maxRedeals: 1 });
  e.startGame({ bidStarter: 0 });
  for (let k = 0; k < 3; k++) e.bid(e.bidTurn, 0);
  assert.equal(e.phase, Phase.BID);
  const starter = e.bidStarter;
  for (let k = 0; k < 3; k++) e.bid(e.bidTurn, 0);
  assert.equal(e.landlordIndex, starter);
});
test('P0-01 engine: allPassFinal=draw redeals then abandons (流局 0 分) after maxRedeals', () => {
  const e = new DoudizhuEngine({ allPassPolicy: 'redeal', maxRedeals: 2, allPassFinal: 'draw' });
  e.startGame({ bidStarter: 0 });
  for (let round = 0; round < 3; round++) {
    assert.equal(e.phase, Phase.BID);
    for (let k = 0; k < 3; k++) e.bid(e.bidTurn, 0);
  }
  assert.equal(e.phase, Phase.SETTLE);
  assert.equal(e.settlement.reason, 'all_pass_abandon');
  assert.deepEqual(e.settlement.scores, [0, 0, 0]);
});
test('P0-01 engine: random first bidder & kitty revealed to all after bid', () => {
  const starters = new Set();
  for (let i = 0; i < 40; i++) { const e = new DoudizhuEngine(); e.startGame(); starters.add(e.bidStarter); }
  assert.ok(starters.size >= 2, 'bid starter is randomised');
  const e = new DoudizhuEngine();
  e.startGame({ deck: createDeck(), bidStarter: 0 });
  assert.equal(e.getState().bottomRevealed, false);
  e.bid(0, 3);
  const s = e.getState();
  assert.equal(s.bottomRevealed, true);
  assert.equal(s.bottomCards.length, 3);
});

// ── P0-02 结算 4 例 ──
test('P0-02 春天 + 2 炸 + 农民携带不足 (design: settlement-ddz-lose)', () => {
  const r = computeDdzSettlementV2({
    landlord: 2, landlordWin: true, roomBase: 200, bid: 3, bombs: 2, spring: true,
    carry: [128560, 3000, 41200],
  });
  assert.deepEqual(r.shares, [4800, 4800, 0]);
  assert.deepEqual(r.deltas, [-4800, -3000, 7800]);
  assert.equal(r.carryLimited[1], true);
  assert.equal(r.formulas[0], '200 × 3 × 4 × 2');
  assert.ok(r.untriggered.includes('反春') && r.untriggered.includes('王炸'));
});
test('P0-02 反春 + 王炸 + 农民加倍单独结算 (地主=Σ农民份)', () => {
  const r = computeDdzSettlementV2({
    landlord: 0, landlordWin: false, roomBase: 100, bid: 2, rockets: 1, antiSpring: true, farmerDoubles: [1, 2, 1],
  });
  // public = 2(rocket) × 2(anti) = 4; f1 = 100×2×4×2 = 1600, f2 = 800
  assert.deepEqual(r.deltas, [-2400, 1600, 800]);
  assert.equal(r.deltas.reduce((a, b) => a + b, 0), 0);
  assert.equal(r.items.find((x) => x.key === 'antiSpring').on, true);
});
test('P0-02 多炸 + capMultiple 封顶', () => {
  const r = computeDdzSettlementV2({ landlord: 1, landlordWin: true, roomBase: 10, bid: 3, bombs: 4, capMultiple: 32 });
  // 3 × 16 = 48 → capped 32 → 320 each
  assert.deepEqual(r.shareMultiple, [32, 0, 32]);
  assert.deepEqual(r.deltas, [-320, 640, -320]);
  assert.deepEqual(r.multipleCapped, [true, false, true]);
});
test('P0-02 地主筹码不足：按农民应得比例分配，溢出转另一农民；无负筹码', () => {
  const r = computeDdzSettlementV2({
    landlord: 0, landlordWin: false, roomBase: 100, bid: 3, bombs: 1, farmerDoubles: [1, 2, 1],
    carry: [1500, 300, 999999],
  });
  // shares: f1 = 100×3×2×2 = 1200, f2 = 600; landlord carries 1500 → pays 1500; f1 capped by own carry 300 → overflow to f2 (cap 600)
  assert.equal(r.deltas[0], -900);
  assert.deepEqual(r.deltas.slice(1), [300, 600]);
  for (let i = 0; i < 3; i++) assert.ok(r.deltas[i] >= -(r.carry[i] ?? Infinity));
  const r2 = computeDdzSettlementV2({ landlord: 0, landlordWin: true, roomBase: 100, bid: 3, carry: [100, 5000, 5000] });
  assert.deepEqual(r2.deltas, [100, -50, -50], 'landlord wins ≤ own carry; farmers pay proportionally');
});
test('P0-02 allocateCapped keeps exact integer totals', () => {
  assert.deepEqual(allocateCapped(7, [1, 1, 1], [10, 10, 10]).reduce((a, b) => a + b, 0), 7);
  assert.deepEqual(allocateCapped(10, [1, 1], [3, 100]), [3, 7]);
});

// ── P0-04 超时 3 场景 ──
const C = (rank, suit = 's', id = `${rank}${suit}`) => ({ rank, suit, id });
test('P0-04 timeout: bid → 不叫', () => {
  assert.deepEqual(timeoutAction({ phase: 'bid' }), { kind: 'bid', score: 0 });
});
test('P0-04 timeout: lead → 最小单张; follow → 不出', () => {
  const hand = [C(9), C(3, 'h'), C(14), C(3, 's')];
  const a = timeoutAction({ phase: 'play', hand, mustFollow: false });
  assert.equal(a.kind, 'play');
  assert.equal(a.cards[0].rank, 3);
  assert.equal(smallestSingle(hand).rank, 3);
  assert.deepEqual(timeoutAction({ phase: 'play', hand, mustFollow: true }), { kind: 'pass' });
});
test('P0-04 last card auto-plays when legal', () => {
  assert.equal(autoLastCard({ hand: [C(5)] }).kind, 'play');
  const prev = parseHand([C(9, 'h')]);
  assert.equal(autoLastCard({ hand: [C(12)], prevHand: prev, parseHand, canBeat }).kind, 'play');
  assert.equal(autoLastCard({ hand: [C(4)], prevHand: prev, parseHand, canBeat }), null);
  assert.equal(autoLastCard({ hand: [C(4), C(5)] }), null);
});
