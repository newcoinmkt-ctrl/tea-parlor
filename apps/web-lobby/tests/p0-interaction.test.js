import test from 'node:test';
import assert from 'node:assert/strict';
import { nextHint, hintKey, ddzActionState, shouldBlockScroll, ddzClockSpec } from '../src/net/ddz-p0-interaction.js';
import { findBeatingHands, parseHand } from '../src/jj/rules.js';

const C = (rank, suit, id) => ({ rank, suit, id: id || `${rank}_${suit}` });

test('P0-03 hint cycles through all beating plays (small → large) and wraps', () => {
  const hand = [C(4, 0), C(6, 1), C(9, 2), C(13, 3)];
  const prev = parseHand([C(5, 0, 'p5')]);
  const key = hintKey(hand, [{ id: 'p5' }]);
  let st = null;
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const r = nextHint(st, { hand, prev, findBeatingHands, key });
    st = r.state;
    seen.push(r.cards[0].rank);
  }
  assert.deepEqual(seen, [6, 9, 13, 6], 'cycles 6 → 9 → K → back to 6; never offers the unbeatable 4');
  const none = nextHint(null, { hand: [C(3, 0)], prev: parseHand([C(15, 0, 'two')]), findBeatingHands, key: 'x' });
  assert.equal(none.cards, null, 'no beat → null (UI highlights 不出)');
});

test('P0-03 hint resets when hand / prev changes', () => {
  const hand = [C(6, 1), C(9, 2)];
  const prev = parseHand([C(5, 0, 'p5')]);
  const a = nextHint(null, { hand, prev, findBeatingHands, key: 'k1' });
  const b = nextHint(a.state, { hand, prev, findBeatingHands, key: 'k2' });
  assert.equal(b.index, 0);
});

test('P0-03 first lead hides 不出; illegal selection keeps 出牌 grey', () => {
  assert.deepEqual(ddzActionState({ myPlay: true, isLead: true, selectionLegal: false }), { showPass: false, passEnabled: false, playEnabled: false, hintEnabled: true });
  assert.equal(ddzActionState({ myPlay: true, isLead: false, selectionLegal: true }).showPass, true);
  assert.equal(ddzActionState({ myPlay: true, isLead: false, selectionLegal: true }).playEnabled, true);
  assert.equal(ddzActionState({ myPlay: false }).playEnabled, false);
});

test('P0-03 drag-select blocks scroll only once a pan started', () => {
  assert.equal(shouldBlockScroll({ dragActive: true, dragMoved: false }), false);
  assert.equal(shouldBlockScroll({ dragActive: true, dragMoved: true }), true);
});

test('P0-04 client clock uses config seconds locally and server deadline online', () => {
  const rules = { bidSeconds: 20, playSeconds: 15, leadSeconds: 15 };
  assert.equal(ddzClockSpec({ phase: 'bid', bidTurn: 0, bidCount: 1 }, rules).seconds, 20);
  const lead = ddzClockSpec({ phase: 'play', currentPlayer: 0, lastPlay: null, playedCards: [] }, rules);
  assert.equal(lead.seconds, 15);
  assert.equal(lead.lead, true);
  const on = ddzClockSpec({ online: true, turn: { seat: 0, deadline: 50_000, seconds: 15 }, serverNow: 40_000, serverRecvAt: 1_000 }, rules);
  assert.equal(on.endsAt, 11_000, 'deadline translated into local clock');
  assert.equal(on.mine, true);
});
