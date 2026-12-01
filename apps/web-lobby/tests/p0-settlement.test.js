// P0-07 unified settlement page builders (design chaguan-ui/p0/settlement.js renderSettlement).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ddzSettleConfig, mjSettleConfig, gdSettleConfig, settlementStageHTML } from '../src/ui/chaguan-v2/settlement.js';
import { computeDdzSettlementV2 } from '../../../packages/doudizhu-engine/src/settlement-v2.js';

const names = ['一盏清茶', '店小二', '茶娘'];

test('P0-07 DDZ lose (farmer, landlord wins with bombs): title/rows/倍数明细/formula, 3 buttons', () => {
  const v2 = computeDdzSettlementV2({ landlord: 1, roomBase: 100, bid: 3, bombs: 1, landlordWin: true, farmerDoubles: [1, 1, 1], carry: [100000, 100000, 100000] });
  const c = ddzSettleConfig({ me: 0, names, settleV2: v2, landlord: 1, bid: 3 }, { myCoins: 12345 });
  assert.equal(c.mood, 'lose'); assert.equal(c.title, '农民失败');
  assert.equal(c.rows.length, 3); assert.equal(c.rows[0].me, true);
  assert.ok(c.rows.find((r) => r.seat === 1).tags.some((t) => t.t === '地主'));
  assert.equal(c.rows.reduce((s, r) => s + r.delta, 0), 0, 'zero-sum');
  assert.match(c.panel, /倍数明细/); assert.match(c.panel, /cgs-formula/);
  const html = settlementStageHTML({ ...c, asset: '', avatarHTML: () => '' });
  for (const b of ['回大厅', '换桌', '再来一局']) assert.ok(html.includes(b), b);
  assert.doesNotMatch(html, /rotate\(\s*-?90deg/);
});

test('P0-07 DDZ win as landlord + 流局 draw', () => {
  const v2 = computeDdzSettlementV2({ landlord: 0, roomBase: 100, bid: 2, landlordWin: true, carry: [1e6, 1e6, 1e6] });
  const c = ddzSettleConfig({ me: 0, names, settleV2: v2, landlord: 0 });
  assert.equal(c.mood, 'win'); assert.equal(c.title, '地主胜利'); assert.ok(c.rows[0].delta > 0);
  const d = ddzSettleConfig({ me: 0, names, settleV2: { draw: true, deltas: [0, 0, 0], landlordIndex: -1, redeals: 2 } });
  assert.equal(d.title, '本局流局'); assert.match(d.panel, /流局不扣筹码/);
});

test('P0-07 GD: 头游~末游 order, 我方/对方 tags, 升级 panel', () => {
  const c = gdSettleConfig({ names: ['我', '店小二', '茶师傅', '茶娘'], deltas: [1200, -1200, 1200, -1200], finishOrder: [0, 2, 1, 3], pattern: 'double_down', winnerTeam: 0, currentRank: 6, nextRank: 9 });
  assert.equal(c.mood, 'win'); assert.equal(c.title, '我方获胜');
  assert.deepEqual(c.rows.map((r) => r.rank), [1, 2, 3, 4]);
  assert.equal(c.rows[1].seat, 2); assert.ok(c.rows[1].tags.some((t) => t.t === '我方'));
  assert.match(c.panel, /升 3 级/); assert.match(c.panel, /双下/);
});

test('P0-07 MJ: winner row + deltas', () => {
  const c = mjSettleConfig({ names: ['我', '茶师傅', '茶娘', '阿墨'], deltas: [2400, -800, -800, -800], huOrder: [0], winner: 0, finishedReason: 'first_hu', modeName: '推倒胡', stake: 100, dealer: 0 });
  assert.equal(c.mood, 'win'); assert.equal(c.rows.length, 4);
  assert.equal(c.rows.find((r) => r.me).delta, 2400);
});
