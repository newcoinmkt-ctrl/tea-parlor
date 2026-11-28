/** P0-01/02/04/05 · server-authoritative DDZ: config, timers, timeout+trustee, settle v2, reconnect snapshot */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DdzTable } from '../src/ddzLogic.js';
import { resolveTeaRules } from '../../../packages/common/src/tea-rules.js';

async function table(rulesOver, carry) {
  let clock = 1_000_000;
  const t = new DdzTable({ roomKey: 'novice', match: true, autoDeal: false, aiThinkMs: 0, now: () => clock, rules: resolveTeaRules(rulesOver || null) });
  await t.ensureReady();
  t.occupy('u1', '甲', carry);
  t.matchEndsAt = clock - 1;
  await t.completeMatch();
  return { t, tick: (ms) => { clock += ms; }, now: () => clock };
}

test('P0-04 timer seconds come from server config (bid 20s default, override 9s)', async () => {
  const { t, now } = await table();
  const pub = t.publicState('u1');
  if (pub.phase === 'bid' && pub.turn) {
    assert.equal(pub.turn.seconds, 20);
    assert.equal(pub.turn.deadline - now(), 20_000);
  }
  assert.equal(pub.rules.bidSeconds, 20);
  assert.equal(pub.rules.playSeconds, 15);
  const { t: t2 } = await table({ ddz: { bidSeconds: 9, playSeconds: 7 } });
  assert.equal(t2.publicState('u1').rules.bidSeconds, 9);
  assert.equal(t2.publicState('u1').rules.playSeconds, 7);
});

async function untilHumanTurn(t, phase, follow) {
  for (let i = 0; i < 40; i++) {
    const t0 = await table();
    const tb = t0.t;
    const me = tb.seatOf('u1');
    const st = tb.engine.getState();
    if (phase === 'bid' && st.phase === 'bid' && st.bidTurn === me) return tb;
    if (phase === 'play') {
      if (st.phase === 'bid' && st.bidTurn === me) tb.bid('u1', 3);
      const s2 = tb.engine.getState();
      if (s2.phase !== 'play' || s2.currentPlayer !== me) continue;
      const isFollow = !!(s2.lastPlay && s2.lastPlay.player !== me);
      if (isFollow === follow) return tb;
    }
  }
  return null;
}

test('P0-04 scenario 1: bid timeout → 不叫 + trustee (cancellable)', async () => {
  const t = await untilHumanTurn(null, 'bid');
  assert.ok(t, 'found human bid turn');
  const me = t.seatOf('u1');
  const key = t.syncTurnClock().key;
  assert.equal(t.onTurnTimeout('stale-key'), false, 'stale key ignored');
  assert.equal(t.onTurnTimeout(key), true);
  assert.equal(t.engine.bidScores[me], 0);
  assert.equal(t.seats[me].trustee, true);
  assert.equal(t.publicState('u1').myTimeoutTrustee, true);
  t.setFullTrustee('u1', false);
  assert.equal(t.seats[me].trustee, false);
  assert.equal(t.publicState('u1').myTimeoutTrustee, false);
});

test('P0-04 scenario 2: lead timeout → plays smallest single', async () => {
  const t = await untilHumanTurn(null, 'play', false);
  assert.ok(t, 'found human lead turn');
  const me = t.seatOf('u1');
  const minRank = Math.min(...t.engine.hands[me].map((c) => c.rank));
  const before = t.engine.hands[me].length;
  t.onTurnTimeout(t.syncTurnClock().key);
  assert.equal(t.engine.hands[me].length <= before - 1, true);
  assert.equal(t.engine.playedByPlayer[me][0].rank, minRank);
  assert.equal(t.seats[me].trustee, true);
});

test('P0-04 scenario 3: follow timeout → 不出 + trustee', async () => {
  let t = null;
  for (let tries = 0; tries < 30 && !t; tries++) {
    const tb = await untilHumanTurn(null, 'play', false);
    if (!tb) continue;
    const me = tb.seatOf('u1');
    for (let k = 0; k < 10; k++) {
      const st = tb.engine.getState();
      if (st.phase !== 'play') break;
      if (st.currentPlayer !== me) break;
      if (st.lastPlay && st.lastPlay.player !== me) { t = tb; break; }
      const c = tb.engine.hands[me].slice().sort((a, b) => a.rank - b.rank)[0];
      tb.play('u1', [c.id]);
    }
  }
  assert.ok(t, 'reached a human follow turn');
  const me = t.seatOf('u1');
  const playedBefore = t.engine.playedByPlayer[me].length;
  const passBefore = t.engine.passCount;
  const key = t.syncTurnClock().key;
  assert.equal(t.syncTurnClock().kind, 'follow');
  assert.equal(t.onTurnTimeout(key), true);
  assert.equal(t.lastAuto.kind, 'timeout_pass');
  assert.ok(t.engine.playedByPlayer[me].length >= playedBefore);
  assert.equal(t.seats[me].trustee, true);
  void passBefore;
});

test('P0-02 server settlement uses v2 (breakdown + carry clamp, no negative chips)', async () => {
  const { t } = await table(null, 50);
  t.setFullTrustee('u1', true);
  t.driveAi();
  assert.equal(t.phase, 'settle');
  const pub = t.publicState('u1');
  assert.ok(pub.settleV2, 'settleV2 present');
  if (!pub.settleV2.draw) {
    assert.ok(pub.settleV2.items.find((x) => x.key === 'bid'));
    assert.ok(pub.scores[0] >= -50, `my loss ≤ carry: ${pub.scores[0]}`);
    assert.equal(pub.scores.reduce((a, b) => a + b, 0), 0);
  }
});

test('P0-05 reconnect snapshot restores hand/bottom/multiplier/turn/remaining/counter', async () => {
  const { t, tick } = await table();
  const me = t.seatOf('u1');
  if (t.engine.getState().phase === 'bid' && t.engine.bidTurn === me) t.bid('u1', 3);
  const before = t.publicState('u1');
  t.disconnect('u1');
  assert.equal(t.publicState('u1').offlineSeats[0], true);
  tick(4000);
  t.reconnect('u1', '甲');
  const after = t.publicState('u1');
  assert.deepEqual(after.myHand.map((c) => c.id), before.myHand.map((c) => c.id));
  assert.deepEqual(after.bottom, before.bottom);
  assert.equal(after.multiplier, before.multiplier);
  assert.deepEqual(after.turn?.seat, before.turn?.seat);
  if (after.turn && before.turn) assert.equal(after.turn.deadline, before.turn.deadline, 'remaining time continues (not reset)');
  assert.ok(after.cardCounter && Object.keys(after.cardCounter).length === 15);
  assert.ok(Array.isArray(after.playedCards), 'played history restored for the counter');
  assert.deepEqual(after.playedCards.map((c) => c.id), before.playedCards.map((c) => c.id));
  assert.equal(after.offlineSeats[0], false);
  assert.equal(after.rules.trusteeAfterMs, 30000);
});

test('P0-01 server honours allPassPolicy=redeal from config', async () => {
  const { t } = await table({ ddz: { allPassPolicy: 'redeal', maxRedeals: 0 } });
  assert.equal(t.engine.allPassPolicy, 'redeal');
  assert.equal(t.publicState('u1').rules.allPassPolicy, 'redeal');
});
