import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFinish, calculateLevelProgress, GuanDanSettlement } from '../src/settlement.js';

test('双下 default = 升3, 1+3 = 升2, 1+4 = 升1', () => {
  assert.equal(analyzeFinish([0, 2, 1, 3]).upgrade, 3);
  assert.equal(analyzeFinish([0, 1, 2, 3]).upgrade, 2);
  assert.equal(analyzeFinish([0, 1, 3, 2]).upgrade, 1);
});

test('levels option reconfigures upgrade counts (tea-rules gd.doubleDownLevels)', () => {
  assert.equal(analyzeFinish([0, 2, 1, 3], { double_down: 4 }).upgrade, 4);
  assert.equal(calculateLevelProgress([0, 2, 1, 3], { currentLevel: 2, levels: { double_down: 4 } }).nextLevel, 6);
  const s = new GuanDanSettlement({ levels: { double_down: 4 } });
  assert.equal(s.settleHand([0, 2, 1, 3]).levelAfter, 6);
  assert.equal(new GuanDanSettlement().settleHand([0, 2, 1, 3]).levelAfter, 5);
});
