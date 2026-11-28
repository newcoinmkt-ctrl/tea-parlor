/** Ed-decided rule values wired through the client: offline GD levels, tiers, caps, ads, timers, all-pass */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveTeaRules, ddzCapMultiple, ddzCarryCap } from '../../../packages/common/src/tea-rules.js';
import { adSlotAllowed } from '../src/shared/branding.js';

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

async function loadGdEngine() {
  // the browser module imports /vendor/guandan-engine/…; point it at the package for node
  const src = read('games/guandan/engine.js').replace("'/vendor/guandan-engine/index.js'", `'${pathToFileURL(new URL('../../../packages/guandan-engine/src/index.js', import.meta.url).pathname).href}'`);
  const f = join(mkdtempSync(join(tmpdir(), 'gde-')), 'engine.mjs');
  writeFileSync(f, src);
  return import(pathToFileURL(f).href);
}

test('offline/single-player 掼蛋 reads gd.doubleDownLevels (no hardcoded 3)', async () => {
  const { createGuanDanTable } = await loadGdEngine();
  const def = createGuanDanTable({ skipTribute: true, levels: { double_down: 3, one_three: 2, one_four: 1 } });
  assert.equal(def.career.levels.double_down, 3);
  assert.equal(def.career.settleHand([0, 2, 1, 3]).levelAfter, 5, '2 +3 = 5 (双下升3)');
  const cfg = createGuanDanTable({ skipTribute: true, levels: { double_down: 4 } });
  assert.equal(cfg.career.levels.double_down, 4);
  assert.equal(cfg.career.settleHand([0, 2, 1, 3]).levelAfter, 6, 'configurable → 双下升4');
  const src = read('games/guandan/engine.js');
  assert.doesNotMatch(src, /pattern === 'double_down' \? 3/);
  assert.match(read('games/guandan/ui.js'), /gdLevelsFor\('double_down'/);
});

test('v2 room select: 4 tiers 新手/初级/中级/高级, stakes 10/50/200/1000, entry = base×100', () => {
  const src = read('app.js');
  assert.match(src, /gold: \['novice', 'classic', 'mid', 'high'\]/);
  assert.match(src, /DDZ_TIER_LABEL = \['新手', '初级', '中级', '高级'\]/);
  assert.doesNotMatch(src, /rooms: \['novice', 'classic', 'normal', 'mid', 'high', 'top'\]/);
  assert.match(src, /ROOMS\[rid\]/);
  const r = resolveTeaRules();
  assert.deepEqual(Object.values(r.ddz.rooms).slice(0, 4).map((x) => x.base), [10, 50, 200, 1000]);
  assert.match(read('ui/chaguan-v2/lobby.css'), /#ddzRoomGrid \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
});

test('caps: 64× normal rooms, 32× novice; novice carry limited by entryMax', () => {
  const r = resolveTeaRules();
  assert.equal(ddzCapMultiple(r, 'novice'), 32);
  for (const k of ['classic', 'mid', 'high', 'friend']) assert.equal(ddzCapMultiple(r, k), 64);
  assert.equal(ddzCarryCap(r, 'novice'), 5000);
  const src = read('app.js');
  assert.match(src, /capMultiple: ddzCapMultiple\(TEA_RULES, game\.roomId\)/);
  assert.match(src, /carry: \[0, 1, 2\]\.map\(\(i\) => \(i === HUMAN \? ddzCarryOf\(game\.roomId\)/);
});

test('ads: only felt-centre watermark + card back; everything else gated off, slots kept', () => {
  assert.equal(adSlotAllowed('doudizhu-table-center'), true);
  assert.equal(adSlotAllowed('multi-table-center'), true);
  assert.equal(adSlotAllowed('doudizhu-card-back'), true);
  for (const id of ['doudizhu-table-skin', 'doudizhu-card-face', 'doudizhu-table-rail-left', 'doudizhu-costume-seat-1', 'room-card-low', 'settle-top-right', 'matching-banner']) {
    assert.equal(adSlotAllowed(id), false, id);
  }
  assert.equal(adSlotAllowed('doudizhu-table-center', { tableCenterWatermark: false, cardBack: true }), false, 'configurable');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="ddzSettleAd"/, 'slot element kept');
  assert.match(read('app.js'), /settlementSlot === 'on'/, 'settlement ad only when explicitly turned on');
  const css = read('ui/chaguan-v2/p0.css');
  assert.match(css, /:is\(#ddzSettleAd, \.p0-settle-ad\) \{ display: none !important/);
  assert.match(css, /doudizhu-table-center"\] \{ pointer-events: none !important/, 'watermark never blocks controls');
});

test('timers: local DDZ → auto action first, trustee only after 2 consecutive timeouts', () => {
  const src = read('app.js');
  assert.match(src, /game\.timeoutStreak = \(game\.timeoutStreak \|\| 0\) \+ 1/);
  assert.match(src, /game\.timeoutStreak >= \(TEA_RULES\.ddz\.timeoutsToTrustee \|\| 2\)/);
  assert.match(src, /player === HUMAN && !ddzTimeoutActing && game\) game\.timeoutStreak = 0/);
  const r = resolveTeaRules();
  assert.deepEqual([r.ddz.bidSeconds, r.ddz.leadSeconds, r.ddz.playSeconds, r.gd.tributeSeconds], [15, 20, 15, 15]);
});

test('all-pass: redeal ×2 then first bidder is landlord at 1分 (local) — draw stays configurable', () => {
  const src = read('app.js');
  assert.match(src, /allPassFinal === 'draw'/);
  assert.match(src, /game\.currentBid = 1;/);
  const r = resolveTeaRules();
  assert.equal(r.ddz.maxRedeals, 2);
  assert.equal(r.ddz.allPassFinal, 'starter_landlord');
});

test('disconnect: reconnect window = seat-hold (no forfeit); 18s = banner display only', () => {
  const src = read('net/colyseus-client.js');
  assert.match(src, /holdSeatSeconds/);
  assert.doesNotMatch(src, /forfeitAfterMs = 60000/);
  const r = resolveTeaRules();
  assert.equal(r.reconnect.forfeitAfterMs, 0);
  assert.equal(r.reconnect.bannerSeconds, 18);
});
