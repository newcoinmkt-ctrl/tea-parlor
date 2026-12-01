/** P0-04 · GD / MJ server turn clocks are config-driven; timeout → trustee + AI acts; trustee cancellable */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GdTable } from '../src/gdLogic.js';
import { validateReturnTribute } from '../src/gdLogic.js';
import { MjTable } from '../src/mjLogic.js';
import { resolveTeaRules } from '../../../packages/common/src/tea-rules.js';

test('P0-04 GD: clock seconds from config; first timeout = one-shot auto (no trustee); 2 consecutive → trustee; cancel', async () => {
  let clock = 5_000_000;
  const t = new GdTable({ roomKey: 'novice', match: true, autoDeal: false, aiThinkMs: 0, now: () => clock, rules: resolveTeaRules({ gd: { playSeconds: 11 } }) });
  await t.ensureReady?.();
  t.occupy('u1', '甲');
  t.matchEndsAt = clock - 1;
  await t.completeMatch();
  const me = t.seatOf('u1');
  for (let i = 0; i < 200 && t.phase === 'play' && t.currentSeat !== me; i++) t.driveAi();
  if (t.phase !== 'play') return;
  const c = t.syncTurnClock();
  assert.equal(c.seconds, 11);
  assert.equal(c.deadline - clock, 11_000);
  assert.equal(t.publicState('u1').rules.playSeconds, 11);
  assert.equal(t.onTurnTimeout('nope'), false);
  assert.equal(t.onTurnTimeout(c.key), true);
  assert.equal(t.seats[me].trustee, false, 'first timeout: one-shot auto play only');
  assert.equal(t.seats[me].timeoutStreak, 1);
  // second consecutive timeout on the human's next turn → trustee
  for (let i = 0; i < 200 && t.phase === 'play' && t.currentSeat !== me; i++) t.driveAi();
  if (t.phase === 'play' && t.currentSeat === me) {
    const c2 = t.syncTurnClock();
    assert.equal(t.onTurnTimeout(c2.key), true);
    assert.equal(t.seats[me].trustee, true);
    assert.equal(t.publicState('u1').myTimeoutTrustee, true);
  }
  t.setFullTrustee('u1', false);
  assert.equal(t.seats[me].trustee, false);
});

test('P0-04 MJ: clock seconds from config + timeout trustee', async () => {
  let clock = 9_000_000;
  const t = new MjTable({ roomKey: 'novice', now: () => clock, rules: resolveTeaRules({ mj: { playSeconds: 13 } }) });
  await t.ensureReady?.();
  t.occupy('u1', '甲');
  t.matchEndsAt = clock - 1;
  await t.completeMatch?.();
  if (t.phase !== 'play') return;
  const me = t.seatOf('u1');
  const pub = t.publicState('u1');
  assert.equal(pub.rules.playSeconds, 13);
  if (t.table.currentPlayer === me) {
    const c = t.syncTurnClock();
    assert.equal(c.seconds, 13);
    assert.equal(t.onTurnTimeout(c.key), true);
    assert.equal(t.seats[me].trustee, false, 'first MJ timeout: one-shot discard, not trustee');
    assert.equal(t.seats[me].timeoutStreak, 1);
  }
});

test('P0-GD (Ed) 还贡 only rank ≤10 — server validator (tribute flow itself is P1)', () => {
  assert.equal(validateReturnTribute({ rank: 10 }).ok, true);
  assert.equal(validateReturnTribute({ rank: 5 }).ok, true);
  assert.equal(validateReturnTribute({ rank: 11 }).ok, false);
  assert.equal(validateReturnTribute({ rank: 14 }).ok, false);
  assert.equal(validateReturnTribute({ rank: 17 }).ok, false);
  assert.equal(validateReturnTribute({ rank: 9 }, resolveTeaRules({ gd: { tributeReturnLimit: 'lt10' } })).ok, true);
  assert.equal(validateReturnTribute({ rank: 10 }, resolveTeaRules({ gd: { tributeReturnLimit: 'lt10' } })).ok, false);
});

test('P0-GD (Ed) 双下 = 升3级 on the server, and gd.doubleDownLevels reconfigures it', async () => {
  for (const [lv, expect] of [[undefined, 3], [4, 4]]) {
    const rules = resolveTeaRules(lv ? { gd: { doubleDownLevels: lv } } : null);
    let clock = 7_000_000;
    const t = new GdTable({ roomKey: 'novice', match: true, autoDeal: false, aiThinkMs: 0, now: () => clock, rules });
    await t.ensureReady?.();
    t.occupy('u1', '甲');
    t.matchEndsAt = clock - 1;
    await t.completeMatch();
    assert.equal(t.career.levels.double_down, expect);
  }
});
