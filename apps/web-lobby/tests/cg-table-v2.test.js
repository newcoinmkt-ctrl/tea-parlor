import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/ui/chaguan-v2/table-v2.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../src/ui/chaguan-v2/table-v2.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/net/hand-layout.js', import.meta.url), 'utf8');

test('table-v2 skin is linked and gated to v2 landscape; mahjong v2 covers 4p, 2p and 日麻', () => {
  assert.match(html, /chaguan-v2\/table-v2\.css/);
  assert.ok(!/\n\s*#multiGameView/.test(css), 'every rule is prefixed by the v2 flag');
  assert.match(css, /html\[data-cg-ui="v2"\]\.cg-mj-v2/);
  assert.match(js, /data-game'\) !== 'mahjong'/);
  assert.match(js, /mj-4p'\) \|\| v\.classList\.contains\('mj-2p'\)/);
  assert.match(css, /#rkDoraBar/);
  assert.match(css, /\.mj-2p \.cg-mj-sign\.s1/);
});

test('DDZ v2: fan hand math is wired (pivot tx/rot vars) and selection lift rides the same transform', () => {
  assert.match(layout, /export function applyDdzFan/);
  assert.match(css, /translateX\(var\(--cg-tx, 0px\)\) rotate\(var\(--cg-rot, 0deg\)\) translateY\(-42px\)/);
  assert.match(css, /\.cg-sign/);
  assert.match(css, /#cgDdzChat/);
});

test('麻将 v2: 52px-class 3D tiles, 5-column discards, big 碰/杠/胡/过 + alarm clock', () => {
  assert.match(css, /repeat\(5, 22px\)/);
  assert.match(css, /cg-mj-clock/);
  for (const a of ['peng', 'gang', 'hu', 'pass']) assert.match(css, new RegExp(`data-mj-act="${a}"`));
  assert.match(css, /height: 52px !important; min-width: 86px/);
  assert.match(layout, /mjv2 \? 50 : 36/);
});

test('2026-12-04: poker-family tables, result modal, room-select and DDZ gaps are skinned', () => {
  for (const k of ['nn-active', 'zjh-active', 'bj-active']) assert.match(css, new RegExp(`#multiGameView\\.${k}`));
  assert.match(css, /#texasTableView/);
  assert.match(css, /:is\(#texasResultModal, #mgResultModal\) \.tx-result-panel/);
  assert.match(css, /section\.room-band\[data-room-game\]:not\(\[data-room-game="doudizhu"\]\)/);
  assert.match(css, /play-zone-left > :is\(\.pass-bubble, \.bid-bubble\)/);
  assert.match(css, /#cgDdzTrustee/);
  assert.match(js, /function ensureTrustee/);
  assert.match(js, /\$\('#trusteeButton'\)\?\.click\(\)/);
  assert.match(js, /cg-land/);
});
