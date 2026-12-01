import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerStateFrom, reconnectDelays, isConsentedClose } from '../src/net/reconnect-state.js';

test('P0-05 banner: reconnecting shows warn bar; 18s is only the banner display duration', () => {
  const b = bannerStateFrom({ net: { status: 'reconnecting', since: 0 }, now: 4000, rules: { bannerSeconds: 18 } });
  assert.equal(b.top.kind, 'warn');
  assert.equal(b.top.countdown, 14);
  assert.equal(b.top.title, '重连中…');
  assert.equal(b.actionsOff, true, 'actions locked while reconnecting');
  assert.equal(b.trusteeRow, false);
  const late = bannerStateFrom({ net: { status: 'reconnecting', since: 0 }, now: 19000, rules: { bannerSeconds: 18 } });
  assert.equal(late.top.kind, 'info', 'after bannerSeconds the countdown ends; seat is still held (no forfeit)');
  assert.match(late.top.text, /座位已保留/);
  assert.equal(late.trusteeRow, true);
});

test('P0-05 banner: restored shows ok bar for restoredBannerMs then hides', () => {
  const ok = bannerStateFrom({ net: { status: 'restored', restoredAt: 1000 }, now: 2000, myTurn: true });
  assert.equal(ok.top.kind, 'ok');
  assert.match(ok.top.text, /轮到你出牌/);
  assert.equal(bannerStateFrom({ net: { status: 'restored', restoredAt: 1000 }, now: 4000 }).top, null);
});

test('P0-05 banner: self trustee row + opponent offline toast', () => {
  const b = bannerStateFrom({ net: { status: 'online' }, room: { myTimeoutTrustee: true, offlineSeats: [false, true, false] }, names: ['我', '店小二', '掌柜'] });
  assert.equal(b.trusteeRow, true);
  assert.deepEqual(b.offlineSeats, [1]);
  assert.match(b.toast, /店小二 掉线/);
});

test('P0-05 reconnect backoff bounded by forfeit window; consented codes skip reconnect', () => {
  const d = reconnectDelays(60000);
  assert.ok(d.reduce((a, b) => a + b, 0) <= 60000);
  assert.equal(d[0], 500);
  assert.equal(isConsentedClose(4000), true);
  assert.equal(isConsentedClose(1006), false);
});
