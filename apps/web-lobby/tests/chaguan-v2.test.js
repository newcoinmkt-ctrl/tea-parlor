import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCgConfig, saveCgFlag, CG_DEFAULTS, CG_LOBBY_GAMES } from '../src/ui/chaguan-v2/config.js';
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
  const txt = JSON.stringify(CG_LOBBY_GAMES);
  assert.doesNotMatch(txt, /chain|stars|ton\b|usdt|withdraw|链游|提现/i);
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
