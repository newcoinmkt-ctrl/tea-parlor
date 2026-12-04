import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../src/ui/chaguan-v2/mahjong-jj.css');
const js = read('../src/ui/chaguan-v2/mahjong-jj.js');
const tv2 = read('../src/ui/chaguan-v2/table-v2.js');
const settle = read('../src/ui/chaguan-v2/settlement.js');
const html = read('../index.html');
const ui = read('../src/games/mahjong/ui.js');

test('JJ 麻将 skin is linked after table-v2 and gated to html.cg-mj-jj (mahjong only)', () => {
  assert.ok(html.indexOf('chaguan-v2/mahjong-jj.css') > html.indexOf('chaguan-v2/table-v2.css'));
  const rules = css.split('}').map((r) => r.trim()).filter((r) => r && !r.startsWith('/*') && !r.startsWith('@keyframes') && !/^(from|to)\b/.test(r));
  for (const r of rules) {
    const sel = r.replace(/\/\*[\s\S]*?\*\//g, '').split('{')[0].trim();
    if (!sel || /^\d|^from|^to/.test(sel)) continue;
    assert.match(sel, /cg-mj-jj/, `rule not gated: ${sel.slice(0, 80)}`);
  }
  assert.doesNotMatch(css, /#(tableView|texasTableView)\b/);
  assert.match(tv2, /jjSkinEnabled\(\)\) \{ tickMahjongJJ\(v\)/);
  assert.match(js, /mjskin/);
});

test('JJ settle stays on the table: no v2 settle page, no result modal, again/lobby proxied', () => {
  assert.match(settle, /kind === 'mj' && document\.documentElement\.classList\.contains\('cg-mj-jj'\)/);
  assert.match(css, /cg-mj-jj-settle\[data-cg-ui="v2"\] #mgResultModal \{ display: none/);
  assert.match(js, /#mgResultAgain/);
  assert.match(js, /#mgResultLobby/);
  assert.match(ui, /hands: \(snap\.hands \|\| \[\]\)\.map/);
});

test('no JJ brand text on our table; watermark is 推倒胡 / mode name', () => {
  assert.doesNotMatch(js, /JJ麻将|jj麻将/);
  assert.match(js, /'推倒胡'/);
});
