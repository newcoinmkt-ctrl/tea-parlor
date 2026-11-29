import test from 'node:test';
import assert from 'node:assert/strict';
import { createTexasTable, Phase } from '../src/texas/engine.js';
import { createCard } from '../src/texas/cards.js';

test('short all-in with best hand only wins the main pot', () => {
  const t = createTexasTable({
    names: ['A', 'B', 'C'],
    buyIn: 1000,
    smallBlind: 10,
    bigBlind: 20,
    button: 0,
  });
  t.startHand();
  const st = t.state;
  st.stacks[0] = 30;
  st.holes = [
    [createCard(14, 0), createCard(14, 1)],
    [createCard(2, 2), createCard(7, 3)],
    [createCard(3, 2), createCard(8, 3)],
  ];
  // pop() 从末尾发牌：flop 3 + turn + river
  st.deck = [
    createCard(12, 0),
    createCard(10, 1),
    createCard(9, 2),
    createCard(6, 3),
    createCard(5, 0),
    createCard(4, 1),
  ];

  assert.equal(t.applyAction(0, { type: 'allin' }).ok, true);
  assert.equal(t.applyAction(1, { type: 'call' }).ok, true);
  assert.equal(t.applyAction(2, { type: 'raise', amount: 200 }).ok, true);
  assert.equal(t.applyAction(1, { type: 'call' }).ok, true);

  let guard = 0;
  while (st.phase !== Phase.SETTLE && guard++ < 20) {
    const seat = st.current;
    if (st.phase === Phase.SETTLE || st.phase === Phase.SHOWDOWN) break;
    if (st.folded[seat] || st.allIn[seat]) break;
    const r = t.applyAction(seat, { type: 'check' });
    if (!r.ok) {
      const call = t.applyAction(seat, { type: 'call' });
      assert.equal(call.ok, true, call.reason);
    }
  }

  assert.equal(st.phase, Phase.SETTLE);
  // 主池 30×3=90 归短筹 AA；边池 170×2=340 归 8 高的长筹
  assert.equal(st.stacks[0], 90);
  assert.ok(st.stacks[2] > st.stacks[1]);
  assert.equal(st.stacks[0] + st.stacks[1] + st.stacks[2], 2030);
});

test('a short all-in does not reopen raising for a player who already called', () => {
  const table = createTexasTable();
  table.startHand();
  table.state.stacks[2] = 10;
  assert.ok(table.applyAction(0, { type: 'call' }).ok);
  assert.ok(table.applyAction(1, { type: 'call' }).ok);
  assert.ok(table.applyAction(2, { type: 'allin' }).ok);
  assert.deepEqual(table.getLegalActions(0).map(({ type }) => type), ['fold', 'call']);
  assert.equal(table.applyAction(0, { type: 'raise', amount: 50 }).reason, 'raise_not_reopened');
  assert.equal(table.applyAction(0, { type: 'allin' }).reason, 'raise_not_reopened');
  assert.ok(table.applyAction(0, { type: 'call' }).ok);
  assert.ok(table.applyAction(1, { type: 'fold' }).ok);
  assert.equal(table.state.phase, Phase.SETTLE);
  assert.equal(table.state.board.length, 5);
});

test('opening bet must reach the big blind unless it uses the last chips', () => {
  const table = createTexasTable();
  table.startHand();
  assert.ok(table.applyAction(0, { type: 'call' }).ok);
  assert.ok(table.applyAction(1, { type: 'call' }).ok);
  assert.ok(table.applyAction(2, { type: 'check' }).ok);
  assert.equal(table.state.phase, Phase.FLOP);
  assert.equal(table.applyAction(1, { type: 'bet', amount: 1 }).reason, 'min_raise');
  assert.ok(table.applyAction(1, { type: 'bet', amount: 20 }).ok);
});

test('0.5-chip table splits a tied 2.5 pot without creating chips', () => {
  const table = createTexasTable({ smallBlind: 0.5, bigBlind: 1, buyIn: 10 });
  table.startHand();
  table.state.deck = [10, 11, 12, 13, 14].map((rank) => createCard(rank, 0));
  table.state.holes = [
    [createCard(3, 1), createCard(4, 2)],
    [createCard(5, 1), createCard(6, 2)],
    [createCard(8, 1), createCard(9, 2)],
  ];
  assert.equal(table.getLegalActions(0).find(({ type }) => type === 'raise').step, 0.5);
  assert.ok(table.applyAction(0, { type: 'call' }).ok);
  assert.ok(table.applyAction(1, { type: 'fold' }).ok);
  assert.ok(table.applyAction(2, { type: 'check' }).ok);
  for (let i = 0; i < 6; i++) assert.ok(table.applyAction(table.state.current, { type: 'check' }).ok);
  assert.equal(table.state.phase, Phase.SETTLE);
  assert.deepEqual(table.state.stacks, [10, 9.5, 10.5]);
});

test('uncontested pots do not reveal other players’ hole cards', () => {
  const table = createTexasTable();
  table.startHand();
  assert.ok(table.applyAction(0, { type: 'fold' }).ok);
  assert.ok(table.applyAction(1, { type: 'fold' }).ok);
  const state = table.getPublicState(0);
  assert.equal(state.phase, Phase.SETTLE);
  assert.deepEqual(state.holes.slice(1), [[null, null], [null, null]]);
  assert.deepEqual(state.holesRevealed.slice(1), [[], []]);
});
