#!/usr/bin/env node
// P0-09 device overlap / clipping regression (Playwright). Not part of `node --test`; run against a
// local lobby:  PORT=5179 node server.js &  URL=http://127.0.0.1:5179/ node tests/p0-overlap.mjs
// Sizes: iPhone SE 667×375, Android small 740×360, design 844×390, 14 Pro Max 932×430 (landscape).
// Checks per scene: every hand card fully inside the viewport, action buttons + clock do not overlap
// each other or the hand, at least one table ad slot is rendered, and no page-level rotate.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:5179/';
const OUT = process.env.OUT || '/workspace/chaguan-v2-shots/p0/devices';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
mkdirSync(OUT, { recursive: true });
const SIZES = [['se', 667, 375], ['android', 740, 360], ['design', 844, 390], ['promax', 932, 430]];

const probe = (scene) => {
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 2 && r.height > 2 && !el.closest('[hidden]'); };
  const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, id: el.id || el.className?.toString().slice(0, 30) }; };
  const hit = (a, b, pad = 1) => a.l < b.r - pad && b.l < a.r - pad && a.t < b.b - pad && b.t < a.b - pad;
  const W = innerWidth; const H = innerHeight;
  const issues = [];
  let cards; let btns; let ads;
  if (scene === 'gd') {
    cards = [...document.querySelectorAll('#cgGd .cgg-hc')];
    btns = [...document.querySelectorAll('#cgGd .cgg-actions > *, #cgGd .cgg-rt > *, #cgGd .cgg-tr > *')];
    ads = [...document.querySelectorAll('#cgGd [data-ad-slot]')];
  } else {
    cards = [...document.querySelectorAll('#handArea > *')];
    const row = scene === 'bid' ? '#bidControls' : '#playControls';
    btns = [...document.querySelectorAll(`${row} button, ${row} .jj-bid-clock, ${row} .jj-play-clock`)];
    ads = [...document.querySelectorAll('#tableView [data-ad-slot]')];
  }
  cards = cards.filter(vis); btns = btns.filter(vis);
  const cr = cards.map(R);
  cr.forEach((c, i) => { if (c.l < -0.5 || c.r > W + 0.5 || c.t < -0.5 || c.b > H + 0.5) issues.push(`card ${i} clipped ${Math.round(c.l)}..${Math.round(c.r)}×${Math.round(c.t)}..${Math.round(c.b)}`); });
  const br = btns.map(R);
  br.forEach((b, i) => {
    if (b.l < 0 || b.r > W || b.t < 0 || b.b > H) issues.push(`button ${b.id} off-screen`);
    br.forEach((o, j) => { if (j > i && hit(b, o)) issues.push(`button overlap ${b.id} × ${o.id}`); });
    // the hand top strip (first 12px of each card) must stay clear of buttons
    cr.forEach((c) => { if (hit(b, { ...c, b: c.t + 12 }, 2)) issues.push(`button ${b.id} covers hand`); });
  });
  if (!ads.filter(vis).length) issues.push('no visible ad slot');
  const rot = [document.documentElement, document.body, document.querySelector('.lobby-shell'), document.querySelector('#tableView')]
    .filter(Boolean).filter((el) => /matrix\(0, 1, -1, 0|matrix\(0, -1, 1, 0/.test(getComputedStyle(el).transform));
  if (rot.length) issues.push('page-level rotate present');
  return { cards: cards.length, buttons: btns.length, ads: ads.filter(vis).length, issues: [...new Set(issues)] };
};

const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
let bad = 0;
for (const [name, w, h] of SIZES) {
  for (const scene of ['play', 'bid', 'gd']) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(1200);
    if (scene === 'gd') {
      await p.evaluate(() => window.__teaParlor.startGuanDan('novice', { local: true }));
      for (let i = 0; i < 80; i++) { if (await p.evaluate(() => window.__tpGd?.state()?.humanTurn)) break; await p.waitForTimeout(250); }
    } else {
      await p.evaluate(() => window.__teaParlor.start('novice'));
      await p.waitForTimeout(500);
      if (scene === 'play') await p.evaluate(() => window.__teaParlor.forceDdzPlay());
      else for (let i = 0; i < 30; i++) { const ok = await p.evaluate(() => { const g = window.__teaParlor.state().game; return g?.phase === 'bid' && g.bidTurn === 0; }); if (ok) break; await p.waitForTimeout(250); }
    }
    await p.waitForTimeout(700);
    const res = await p.evaluate(probe, scene);
    await p.screenshot({ path: `${OUT}/${name}-${w}x${h}-${scene}.png` });
    if (errs.length) res.issues.push(`pageerror: ${errs[0]}`);
    if (res.issues.length) bad++;
    console.log(`${res.issues.length ? 'FAIL' : 'ok  '} ${name} ${w}×${h} ${scene}: cards=${res.cards} buttons=${res.buttons} ads=${res.ads}${res.issues.length ? `\n      - ${res.issues.join('\n      - ')}` : ''}`);
    await ctx.close();
  }
}
await b.close();
process.exitCode = bad ? 1 : 0;
