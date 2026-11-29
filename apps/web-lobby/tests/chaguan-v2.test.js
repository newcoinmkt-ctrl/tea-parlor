import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCgConfig, saveCgFlag, CG_DEFAULTS, CG_LOBBY_GAMES, CG_MORE_GAMES } from '../src/ui/chaguan-v2/config.js';
import { parseCardText, cardFromText } from '../src/ui/chaguan-v2/cards.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('cg v2: defaults when no query/storage', () => {
  assert.deepEqual(resolveCgConfig({ search: '', storage: mem() }), { ...CG_DEFAULTS });
});

test('cg v2: query beats storage and persists; invalid values ignored', () => {
  const s = mem();
  s.setItem('tp_cg_theme', 'light');
  const c = resolveCgConfig({ search: '?cgAvatar=tg&cgPoker=niuniu&cgui=bogus', storage: s });
  assert.equal(c.avatar, 'tg');
  assert.equal(c.poker, 'niuniu');
  assert.equal(c.theme, 'light');
  assert.equal(c.ui, 'v2');
  assert.equal(s.getItem('tp_cg_avatar'), 'tg');
  assert.equal(saveCgFlag('theme', 'nope', s), false);
  assert.equal(saveCgFlag('ui', 'legacy', s), true);
  assert.equal(resolveCgConfig({ search: '', storage: s }).ui, 'legacy');
  assert.equal(resolveCgConfig({ search: '?cgReset=1', storage: s }).ui, 'v2');
});

test('cg v2: lobby has no chain/Stars/TON/USDT/withdraw entries', () => {
  const txt = JSON.stringify(CG_LOBBY_GAMES) + JSON.stringify(CG_MORE_GAMES);
  assert.doesNotMatch(txt, /chain|stars|ton\b|usdt|withdraw|链游|提现/i);
});

test('cg v2: 德州扑克 is first; coming-soon games live only in 更多', () => {
  assert.equal(CG_LOBBY_GAMES[0].key, 'texas');
  assert.equal(CG_LOBBY_GAMES[0].label, '德州扑克');
  assert.equal(CG_LOBBY_GAMES[0].side, 'texas');
  const mainKeys = CG_LOBBY_GAMES.map((g) => g.key);
  assert.deepEqual(mainKeys.slice(-1), ['more']);
  for (const soon of ['paodekuai', 'wuziqi', 'bisai']) {
    assert.equal(mainKeys.includes(soon), false, soon + ' should not be on the main grid');
  }
  assert.deepEqual(CG_MORE_GAMES.map((g) => g.key), ['paodekuai', 'wuziqi', 'bisai']);
  assert.ok(CG_MORE_GAMES.every((g) => g.soon));
});

test('cg v2: homepage swaps 周边 for 活动中心 and places 约局 next to 快速开始', () => {
  const src = readFileSync(new URL('../src/ui/chaguan-v2/index.js', import.meta.url), 'utf8');
  assert.match(src, /label: '活动中心'/);
  assert.match(src, /data-cg-open="huodong"/);
  assert.doesNotMatch(src, /label: '周边'|data-cg-open="zhoubian"/);
  assert.match(src, /class="cg-yueju"[^>]*data-lobby-action="social"/);
  assert.match(src, /class="cg-cta-row"/);
  assert.match(src, /kind === 'more'/);
  assert.match(src, /每日签到/);
  assert.match(src, /新手礼包/);
  assert.match(src, /限时赛/);
});

test('cg v2: card text parsing', () => {
  assert.deepEqual(parseCardText('K♠').rank, 'K');
  assert.match(cardFromText('10♥'), /cg-card/);
  assert.match(cardFromText('大王'), /cg-card/);
});

test('cg v2: no whole-page rotate and --tg-vh untouched in v2 skin', () => {
  for (const f of ['tokens.css', 'lobby.css', 'tables.css', 'stage.css', 'boot.js', 'index.js', 'tables.js', 'xiangqi-shell.js']) {
    const src = readFileSync(new URL(`../src/ui/chaguan-v2/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /rotate\(\s*-?90deg\)/, f);
    assert.doesNotMatch(src, /--tg-vh\s*:|setProperty\(\s*['"]--tg-vh/, f);
  }
});
