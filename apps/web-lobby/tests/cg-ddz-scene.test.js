import test from 'node:test';
import assert from 'node:assert/strict';
import { ddzSettleConfig, ddzSceneHTML } from '../src/ui/chaguan-v2/settlement.js';

const snap = (over = {}) => ({
  me: 0, names: ['茶馆', '茶友A', '茶友B'], landlord: 2, landlordWin: false, scores: [200, 200, -400], stake: 100, multiplier: 2, bid: 2, bombCount: 1,
  remain: [[], [{ t: '♠K', red: false }, { t: '♥Q', red: true }], Array.from({ length: 12 }, () => ({ t: '♦9', red: true }))], ...over,
});

test('DDZ scene v2: 立绘 scene, 飘分, remaining hands, compact 倍数卡, 3 actions', () => {
  const s = snap();
  const html = ddzSceneHTML(ddzSettleConfig(s, { asset: 'A/' }), s, { asset: 'A/', myCoins: 12345 });
  assert.match(html, /cgd-scene/);
  assert.match(html, /农民胜利/);
  assert.match(html, /char-spirit-cheer\.webp/);
  assert.match(html, /char-teagirl-sad\.webp/); // landlord (seat 2 = right) lost → sad 立绘
  assert.match(html, /data-t="\+200"/);
  assert.match(html, /data-t="-400"/);
  assert.equal((html.match(/cgd-remrow/g) || []).length, 3); // left 1 row + right 12 cards → 2 rows
  assert.match(html, /cgd-det/);
  assert.match(html, /倍数 ×2/);
  for (const a of ['lobby', 'change', 'again']) assert.match(html, new RegExp(`data-cg-settle="${a}"`));
  assert.doesNotMatch(html, /cgs-sheet|cgs-panel/); // old rows/panel layout is retired for DDZ
});

test('DDZ scene v2: draw has no 飘分 and says 流局', () => {
  const s = snap({ settleV2: { draw: true, deltas: [0, 0, 0], landlordIndex: -1, redeals: 2 } });
  const html = ddzSceneHTML(ddzSettleConfig(s, { asset: '' }), s, { asset: '' });
  assert.match(html, /本局流局/);
  assert.doesNotMatch(html, /cgd-big/);
  assert.match(html, /流局不扣筹码/);
});
