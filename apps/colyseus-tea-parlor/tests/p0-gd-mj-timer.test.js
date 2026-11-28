/** P0-04 · GD / MJ server turn clocks are config-driven; timeout → trustee + AI acts; trustee cancellable */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GdTable } from '../src/gdLogic.js';
import { MjTable } from '../src/mjLogic.js';
import { resolveTeaRules } from '../../../packages/common/src/tea-rules.js';

test('P0-04 GD: clock seconds from config; timeout → trustee then cancel', async () => {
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
  assert.equal(t.seats[me].trustee, true);
  assert.equal(t.publicState('u1').myTimeoutTrustee, true);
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
    assert.equal(t.seats[me].trustee, true);
  }
});
