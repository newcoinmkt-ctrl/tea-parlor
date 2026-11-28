import test from 'node:test';
import assert from 'node:assert/strict';
import { TEA_RULES_DEFAULTS, resolveTeaRules, teaRulesFromEnv, ddzRoomDef, ddzCapMultiple, ddzCarryCap, validateTributeReturn, gdLevelsFor } from '../src/tea-rules.js';

test('tea-rules defaults = Ed-decided values', () => {
  const r = resolveTeaRules();
  // timers
  assert.equal(r.ddz.bidSeconds, 15);
  assert.equal(r.ddz.leadSeconds, 20);
  assert.equal(r.ddz.playSeconds, 15);
  assert.equal(r.gd.tributeSeconds, 15);
  assert.equal(r.gd.playSeconds, 15);
  assert.equal(r.ddz.timeoutsToTrustee, 2);
  assert.equal(r.gd.timeoutsToTrustee, 2);
  assert.equal(r.mj.timeoutsToTrustee, 2);
  // all-pass
  assert.equal(r.ddz.allPassPolicy, 'redeal');
  assert.equal(r.ddz.maxRedeals, 2);
  assert.equal(r.ddz.allPassFinal, 'starter_landlord');
  // cap
  assert.equal(r.ddz.capMultiple, 64);
  assert.equal(r.ddz.capMultipleNovice, 32);
  // 掼蛋
  assert.equal(r.gd.doubleDownLevels, 3);
  assert.equal(r.gd.tributeReturnLimit, 'le10');
  // disconnect never forfeits
  assert.equal(r.reconnect.forfeitAfterMs, 0);
  assert.equal(r.reconnect.bannerSeconds, 18);
  // ads
  assert.equal(r.ads.tableCenterWatermark, true);
  assert.equal(r.ads.cardBack, true);
  assert.equal(r.ads.settlementSlot, 'off');
  assert.equal(r.ads.matchingSlot, 'off');
  assert.equal(r.match.maxWaitMs, 3000);
});

test('tea-rules room tiers: 新手/初级/中级/高级 = base 10/50/200/1000, entry = base×100', () => {
  const r = resolveTeaRules();
  const t = r.ddz.rooms;
  assert.deepEqual(['novice', 'classic', 'mid', 'high'].map((k) => t[k].label), ['新手', '初级', '中级', '高级']);
  assert.deepEqual(['novice', 'classic', 'mid', 'high'].map((k) => t[k].base), [10, 50, 200, 1000]);
  assert.equal(t.novice.entryMin, 0);
  assert.equal(t.novice.entryMax, 5000);
  for (const k of ['classic', 'mid', 'high']) assert.equal(t[k].entryMin, t[k].base * 100);
  assert.deepEqual(['classic', 'mid', 'high'].map((k) => t[k].entryMin), [5000, 20000, 100000]);
  assert.equal(ddzRoomDef(r, 'mid').base, 200);
  assert.equal(ddzCapMultiple(r, 'novice'), 32);
  assert.equal(ddzCapMultiple(r, 'classic'), 64);
  assert.equal(ddzCapMultiple(r, 'friend'), 64);
  assert.equal(ddzCarryCap(r, 'novice'), 5000);
  assert.equal(ddzCarryCap(r, 'high'), null);
  // everything stays configurable
  const o = resolveTeaRules('{"ddz":{"rooms":{"novice":{"label":"新手","base":10,"entryMin":0,"entryMax":8000}},"capMultipleNovice":16}}');
  assert.equal(o.ddz.rooms.novice.entryMax, 8000);
  assert.equal(ddzCapMultiple(o, 'novice'), 16);
});

test('还贡 validator: only rank ≤10 (default), jokers never; lt10 / any configurable', () => {
  assert.equal(validateTributeReturn({ rank: 10 }).ok, true);
  assert.equal(validateTributeReturn({ rank: 2 }).ok, true);
  for (const rank of [11, 12, 13, 14]) assert.equal(validateTributeReturn({ rank }).ok, false, `rank ${rank}`);
  assert.equal(validateTributeReturn({ rank: 16 }).reason, 'joker_not_returnable');
  assert.equal(validateTributeReturn({ rank: 10 }, 'lt10').ok, false);
  assert.equal(validateTributeReturn({ rank: 9 }, 'lt10').ok, true);
  assert.equal(validateTributeReturn({ rank: 14 }, 'any').ok, true);
  assert.equal(validateTributeReturn({ rank: 16 }, 'any').ok, false);
  assert.equal(validateTributeReturn(null).ok, false);
});

test('gdLevelsFor reads gd.doubleDownLevels (single source for server + offline)', () => {
  const r = resolveTeaRules();
  assert.equal(gdLevelsFor('double_down', r), 3);
  assert.equal(gdLevelsFor('one_three', r), 2);
  assert.equal(gdLevelsFor('one_four', r), 1);
  assert.equal(gdLevelsFor('other', r), 1);
  const o = resolveTeaRules('{"gd":{"doubleDownLevels":4}}');
  assert.equal(gdLevelsFor('double_down', o), 4);
});

test('tea-rules overrides deep-merge, ignore unknown/mistyped keys, clamp guards', () => {
  const r = resolveTeaRules('{"ddz":{"playSeconds":12,"capMultiple":48,"bogus":1,"bidSeconds":"x"},"match":{"maxWaitMs":9000}}');
  assert.equal(r.ddz.playSeconds, 12);
  assert.equal(r.ddz.capMultiple, 48);
  assert.equal(r.ddz.bidSeconds, 15);
  assert.equal('bogus' in r.ddz, false);
  assert.equal(r.match.maxWaitMs, 3000, 'never above 3s (P0-06)');
  assert.equal(resolveTeaRules('{not json').ddz.playSeconds, 15);
  assert.equal(teaRulesFromEnv({ TEA_RULES_JSON: '{"gd":{"doubleDownLevels":4}}' }).gd.doubleDownLevels, 4);
  assert.ok(Object.isFrozen(TEA_RULES_DEFAULTS));
});
