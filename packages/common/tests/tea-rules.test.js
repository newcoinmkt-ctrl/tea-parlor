import test from 'node:test';
import assert from 'node:assert/strict';
import { TEA_RULES_DEFAULTS, resolveTeaRules, teaRulesFromEnv } from '../src/tea-rules.js';

test('tea-rules defaults = P0 design placeholders', () => {
  const r = resolveTeaRules();
  assert.equal(r.ddz.bidSeconds, 20);
  assert.equal(r.ddz.playSeconds, 15);
  assert.equal(r.ddz.allPassPolicy, 'starter_landlord');
  assert.equal(r.ddz.capMultiple, 0);
  assert.equal(r.gd.doubleDownLevels, 3);
  assert.equal(r.match.maxWaitMs, 3000);
  assert.equal(r.ddz.roomEntryMin.classic, 5000);
});

test('tea-rules overrides deep-merge, ignore unknown/mistyped keys, clamp guards', () => {
  const r = resolveTeaRules('{"ddz":{"playSeconds":12,"capMultiple":64,"bogus":1,"bidSeconds":"x"},"match":{"maxWaitMs":9000}}');
  assert.equal(r.ddz.playSeconds, 12);
  assert.equal(r.ddz.capMultiple, 64);
  assert.equal(r.ddz.bidSeconds, 20);
  assert.equal('bogus' in r.ddz, false);
  assert.equal(r.match.maxWaitMs, 3000, 'never above 3s (P0-06)');
  assert.equal(resolveTeaRules('{not json').ddz.playSeconds, 15);
  assert.equal(teaRulesFromEnv({ TEA_RULES_JSON: '{"gd":{"doubleDownLevels":4}}' }).gd.doubleDownLevels, 4);
  assert.ok(Object.isFrozen(TEA_RULES_DEFAULTS));
});
