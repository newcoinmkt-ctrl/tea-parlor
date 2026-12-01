import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendRoom } from '../src/net/room-recommend.js';

const rooms = [
  { id: 'novice', minEntry: 1000, maxEntry: 15000 },
  { id: 'classic', minEntry: 5000, maxEntry: 40000 },
  { id: 'high', minEntry: 400000 },
];

test('P0-06 recommends the highest enterable tier that fits the balance and counts 可进 N 个场次', () => {
  assert.deepEqual(recommendRoom(rooms, 128560), { id: 'classic', enterable: 2, affordable: true });
  assert.deepEqual(recommendRoom(rooms, 8000), { id: 'classic', enterable: 2, affordable: true });
  assert.deepEqual(recommendRoom(rooms, 2000), { id: 'novice', enterable: 1, affordable: true });
  assert.deepEqual(recommendRoom(rooms, 500000), { id: 'high', enterable: 3, affordable: true });
});

test('P0-06 broke player → lowest tier, not affordable (UI shows 补给 hint, never a recharge entry)', () => {
  assert.deepEqual(recommendRoom(rooms, 10), { id: 'novice', enterable: 0, affordable: false });
});
