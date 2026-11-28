import test from 'node:test';
import assert from 'node:assert/strict';
import { lobbyReturnTarget } from '../src/net/lobby-return.js';

test('P0-07 returning from a table keeps the 游戏 tab page the player came from', () => {
  assert.deepEqual(lobbyReturnTarget({ view: 'rooms', gameType: 'doudizhu' }), { view: 'rooms', gameType: 'doudizhu' });
  assert.deepEqual(lobbyReturnTarget({ view: 'home' }), { view: 'home', gameType: null });
  assert.deepEqual(lobbyReturnTarget({ view: 'recharge' }), { view: 'home', gameType: null });
  assert.deepEqual(lobbyReturnTarget(null), { view: 'home', gameType: null });
});
