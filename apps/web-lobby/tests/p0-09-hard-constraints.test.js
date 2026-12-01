// P0-09 硬约束回归 (H1–H6): no whole-page rotate, ship3b --tg-vh, ad slots kept, no 充提/链 entries,
// exactly 4 bottom tabs, hand fan never pans when it fits. Device-size overlap shots: tools/p0-overlap.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolveTelegramViewportHeight } from '../src/net/table-orient.js';

const SRC = new URL('../src/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, SRC), 'utf8');
const v2 = readdirSync(new URL('ui/chaguan-v2/', SRC)).filter((f) => /\.(css|js)$/.test(f));
const P0_MODULES = ['net/ddz-p0-interaction.js', 'net/reconnect-state.js', 'net/room-recommend.js', 'net/lobby-return.js', 'net/gd-p0.js', 'net/hand-layout.js'];

test('H1 no whole-page / table-root rotate(90deg) in v2 skin, P0 modules or page-root CSS rules', () => {
  for (const f of v2) assert.doesNotMatch(read(`ui/chaguan-v2/${f}`), /rotate\(\s*-?90deg\)/, f);
  for (const f of P0_MODULES) assert.doesNotMatch(read(f), /rotate\(\s*-?90deg\)/, f);
  // any rule targeting html/body/.lobby-shell/#tableView/#multiGameView must not rotate
  const css = readdirSync(SRC).filter((f) => f.endsWith('.css')).map((f) => [f, read(f)]);
  const re = /(^|[},])\s*([^{}]*(?:\bhtml\b|\bbody\b|\.lobby-shell|#tableView|#multiGameView)[^{}]*)\{([^}]*)\}/g;
  for (const [f, src] of css) {
    const body = src.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of body.matchAll(re)) {
      const sel = m[2].trim();
      // only the root element itself (not descendants) — last compound must be a page root
      const last = sel.split(',').map((s) => s.trim().split(/\s+/).pop());
      if (!last.some((s) => /^(html|body)\b|^\.lobby-shell|^#tableView|^#multiGameView/.test(s))) continue;
      assert.doesNotMatch(m[3], /rotate\(\s*-?90deg\)/, `${f}: ${sel}`);
    }
  }
});

test('H2 --tg-vh keeps ship3b (stable height wins, never max(innerHeight, stable)); v2 never writes it', () => {
  assert.equal(resolveTelegramViewportHeight({ innerHeight: 800, viewportStableHeight: 640, viewportHeight: 700 }), 640);
  assert.doesNotMatch(read('net/table-orient.js'), /Math\.max\(\s*(window\.)?innerHeight\s*,\s*[\w.]*viewportStableHeight/);
  for (const f of v2) assert.doesNotMatch(read(`ui/chaguan-v2/${f}`), /--tg-vh\s*:|setProperty\(\s*['"]--tg-vh/, f);
  // every v2 stage layer is sized by --tg-vh (letterbox), not 100vh
  assert.match(read('ui/chaguan-v2/stage.css'), /height:\s*var\(--tg-vh/);
});

test('H3 ad slots kept: DDZ/multi table slots + settlement ad + GD v2 mirror slot', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const slot of ['doudizhu-table-center', 'doudizhu-table-skin', 'doudizhu-card-face', 'multi-table-center', 'multi-table-skin']) {
    assert.match(html, new RegExp(`data-ad-slot="${slot}"`), slot);
  }
  assert.match(html, /id="ddzSettleAd"/);
  assert.match(read('ui/chaguan-v2/guandan.js'), /data-ad-slot="multi-table-center"/);
  // the v2 settlement must not hide the DDZ settlement ad
  assert.doesNotMatch(read('ui/chaguan-v2/settlement.css'), /#ddzSettleAd[^{]*\{[^}]*display:\s*none/);
});

test('H4 no Stars/TON/USDT/chain/withdraw entries in the v2 skin or P0 modules', () => {
  for (const f of [...v2.map((x) => `ui/chaguan-v2/${x}`), ...P0_MODULES]) {
    // the activity-center sheet's disclaimer「不涉及充值/提现」is allowed; any other mention is an entry point
    const src = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/不涉及充值\/提现/g, '');
    assert.doesNotMatch(src, /\bStars\b|\bTON\b|USDT|withdraw|提现|链游/, f);
  }
});

test('H5 bottom tab bar has exactly 4 tabs: 游戏 / 活动中心 / 发现 / 我', () => {
  const src = read('ui/chaguan-v2/index.js');
  const tabs = [...src.matchAll(/\{\s*label:\s*'([^']+)',\s*icon:\s*ICON\.tab/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['游戏', '活动中心', '发现', '我']);
});

test('H6 hand fan: touch-action none when it fits, pan-x only when it must scroll', () => {
  const src = read('net/hand-layout.js');
  assert.match(src, /setProperty\("touch-action", fanScrolls \? "pan-x" : "none"/);
  assert.match(read('ui/chaguan-v2/guandan.css'), /\.cgg-hand \{[^}]*touch-action: none/);
});
