// P0-08 掼蛋 v2 skin: pure helpers (hand rows, hint cycle, view model) + skin HTML contract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gdHandRows, gdHintList, gdNextHint, gdViewModel, gdCardFace } from '../src/net/gd-p0.js';
import * as eng from '../../../packages/guandan-engine/src/index.js';

const C = (rank, suit, id) => ({ rank, suit, id: id || `${rank}-${suit}` });

test('P0-08 two-row hand: 27 cards → 14 + 13, all inside the 844 stage, every card has a tap target', () => {
  const cards = Array.from({ length: 27 }, (_, i) => ({ id: `c${i}` }));
  const L = gdHandRows(cards);
  assert.equal(L.length, 27);
  assert.equal(L.filter((x) => x.row === 0).length, 14);
  assert.equal(L.filter((x) => x.row === 1).length, 13);
  for (const x of L) { assert.ok(x.x >= 100 && x.x + 48 <= 844 - 100, `card ${x.id} at ${x.x}`); assert.ok(x.y + 68 <= 390); }
  // visible tap strip per card ≥ 29px (step) except the last which is full width
  const r0 = L.filter((x) => x.row === 0).map((x) => x.x);
  for (let i = 1; i < r0.length; i++) assert.ok(r0[i] - r0[i - 1] >= 29);
  assert.equal(gdHandRows(cards.slice(0, 10)).every((x) => x.row === 0), true);
});

test('P0-08 hint cycles small → large with bombs last and wraps; follow hints beat last play', () => {
  const hand = [C(3, 1, 'a'), C(3, 2, 'b'), C(9, 4, 'c'), C(13, 1, 'k1'), C(13, 2, 'k2'), C(13, 3, 'k3'), C(13, 4, 'k4')];
  const lead = gdHintList(hand, null, 2, eng);
  assert.ok(lead.length >= 3);
  assert.deepEqual(lead[0], ['a']); // smallest single first
  const lastIsBomb = lead[lead.length - 1].length === 4;
  assert.ok(lastIsBomb, 'bomb last');
  let h = gdNextHint(lead, null); const first = h.key;
  for (let i = 0; i < lead.length; i++) h = gdNextHint(lead, h.key);
  assert.equal(h.key, first, 'wraps');
  // follow a pair of 5s: only pairs > 5 or bombs
  const follow = gdHintList(hand, [C(5, 1, 'x'), C(5, 2, 'y')], 2, eng);
  assert.ok(follow.length >= 1);
  for (const ids of follow) assert.ok(ids.length === 2 || ids.length >= 4, ids.join());
  assert.ok(!follow.some((ids) => ids.includes('a')), '33 cannot beat 55');
  assert.deepEqual(gdHintList([C(3, 1)], [C(14, 1, 'A')], 2, eng), []);
});

test('P0-08 view model: level HUD, wild label, team levels, seat tags, pass rule', () => {
  const snap = {
    phase: 'play', currentRank: 6, currentSeat: 0, humanTurn: true,
    names: ['我', '茶娘', '茶师傅', '店小二'], handCounts: [27, 27, 25, 27],
    seatPlays: [null, null, { seat: 2, cards: [C(12, 4), C(12, 1)] }, null],
    lastPlay: { seat: 2, cards: [C(12, 4), C(12, 1)] },
    settlement: { teamLevels: [6, 4] }, finished: [],
  };
  const vm = gdViewModel(snap, { turnLeft: 15, passedSeats: [3] });
  assert.equal(vm.rankLabel, '6'); assert.equal(vm.wildLabel, '♥6');
  assert.equal(vm.myLevel, '6'); assert.equal(vm.oppLevel, '4');
  assert.equal(vm.seats[2].tag, '队友'); assert.equal(vm.seats[1].tag, '对手'); assert.equal(vm.seats[3].tag, '对手');
  assert.equal(vm.seats[2].count, 25); assert.equal(vm.seats[3].passed, true);
  assert.equal(vm.canPass, true); assert.equal(vm.clock, 15);
  assert.equal(gdViewModel({ ...snap, lastPlay: null }).canPass, false, 'leading: no 不出');
  assert.equal(gdViewModel({ ...snap, myTeam: 1 }).myLevel, '4', 'online viewer on team 1');
  assert.deepEqual(gdCardFace(C(6, 3), 6), { rank: '6', suit: 'h', wild: true });
  assert.equal(gdCardFace(C(17, 0), 6).rank, 'BJ');
});

test('P0-08 skin markup: design controls present, scale-only stage, no rotate', () => {
  const js = readFileSync(new URL('../src/ui/chaguan-v2/guandan.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/ui/chaguan-v2/guandan.css', import.meta.url), 'utf8');
  for (const s of ['本局打', '逢人配', '我方', '对方', '队友', '对手', '不出', '提示', '出牌', '理牌', '聊天', '托管']) assert.ok(js.includes(s), s);
  assert.ok(!/rotate\(\s*90deg/.test(css + js));
  assert.match(js, /scale\(\$\{k\}\)/);
  const ui = readFileSync(new URL('../src/games/guandan/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /tp:gd-state/); assert.match(ui, /window\.__tpGd = api/);
});
