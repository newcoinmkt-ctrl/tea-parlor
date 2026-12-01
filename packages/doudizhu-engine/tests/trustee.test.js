import test from 'node:test';
import assert from 'node:assert/strict';
import { createCard, parseHand, chooseTrusteeCards } from '../src/index.js';

test('human trustee leads with the smallest single and normally passes when following', () => {
  const small = createCard(3, 0);
  const ace = createCard(14, 0);
  assert.deepEqual(chooseTrusteeCards([ace, small], null), [small]);
  assert.deepEqual(chooseTrusteeCards([ace, small], parseHand([small])), []);
});

test('human trustee plays the last card only when it beats the last play', () => {
  const four = createCard(4, 0);
  assert.deepEqual(chooseTrusteeCards([four], parseHand([createCard(3, 0)])), [four]);
  assert.deepEqual(chooseTrusteeCards([four], parseHand([createCard(5, 0)])), []);
  assert.deepEqual(chooseTrusteeCards([four], parseHand([createCard(3, 0), createCard(3, 1)])), []);
});
