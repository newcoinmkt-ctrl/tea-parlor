/**
 * 茶馆 UI v2 — runtime layer.
 * Mounts the v2 lobby home (hero HUD, quick start, 88px game grid, 4-tab bar), decorates
 * room select / tables / settlement with v2 chrome, and hosts the xiangqi skin shell.
 *
 * Design rules: never replace game logic. Every v2 control re-uses the existing delegated
 * handlers in app.js via data-side-game / data-lobby-action / native .click() on the
 * legacy button, so start → play → settle → lobby flows stay owned by app.js.
 * Off-switch: ?cgui=legacy (see config.js).
 */
import { resolveCgConfig, saveCgFlag, CG_LOBBY_GAMES, CG_MORE_GAMES, CG_POKER_SIDE, CG_CHOICES } from './config.js';
import { mountXiangqiShell } from './xiangqi-shell.js';
import { decorateTables } from './tables.js';
import { mountP0 } from './p0.js?v=cgp0a';
import { mountGuandan } from './guandan.js?v=cgp0a';
import { mountTableV2 } from './table-v2.js';

const ASSET = './public/assets/chaguan-v2/';
const root = document.documentElement;
const cfg = resolveCgConfig({ search: location.search, storage: safeStorage() });
root.setAttribute('data-cg-ui', cfg.ui);
root.setAttribute('data-cg-theme', cfg.theme);
root.setAttribute('data-cg-avatar', cfg.avatar);
root.setAttribute('data-cg-poker', cfg.poker);

function safeStorage() { try { return window.localStorage; } catch (_) { return null; } }
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  msg: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6A2.5 2.5 0 0 1 16.5 16H12l-3.8 2.7c-.7.5-1.7 0-1.7-.85V16H7.5A2.5 2.5 0 0 1 5 13.5v-6Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 10h6M9 12.5h3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.9 3.25h2.2l.3 1.85c.66.17 1.28.45 1.84.82l1.78-.78 1.55 2.68-1.48 1.16c.16.58.24 1.2.24 1.84 0 .64-.08 1.26-.24 1.84l1.48 1.16-1.55 2.68-1.78-.78a6.5 6.5 0 0 1-1.84.82l-.3 1.85h-2.2l-.3-1.85a6.5 6.5 0 0 1-1.84-.82l-1.78.78-1.55-2.68 1.48-1.16A6.3 6.3 0 0 1 5.6 11.82c0-.64.08-1.26.24-1.84L4.36 8.82l1.55-2.68 1.78.78c.56-.37 1.18-.65 1.84-.82l.3-1.85Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><circle cx="12" cy="11.82" r="2.5" stroke="currentColor" stroke-width="1.55"/></svg>',
  coin: '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#E8C547"/><circle cx="9" cy="9" r="6.4" fill="none" stroke="#8A6A12" stroke-width="1"/><rect x="6.6" y="6.6" width="4.8" height="4.8" rx="0.6" fill="none" stroke="#8A6A12" stroke-width="1.15"/></svg>',
  gift: '<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="7" width="13" height="9" rx="1.4" fill="#2C9A72"/><rect x="1.8" y="5" width="14.4" height="3.2" rx="1" fill="#3DB58A"/><rect x="8" y="5" width="2" height="11" fill="#F5D06A"/><path d="M9 5C7.5 2.4 4.6 2.8 5.4 4.6 6 5.6 9 5 9 5Zm0 0c1.5-2.6 4.4-2.2 3.6-.4C12 5.6 9 5 9 5Z" fill="none" stroke="#F5D06A" stroke-width="1.2"/></svg>',
  plus: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8" stroke="#3A240C" stroke-width="1.8" stroke-linecap="round"/></svg>',
  play: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.2 2.6v10.8L13.2 8 4.2 2.6Z" fill="#3A240C"/></svg>',
  tabGame: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.2" y="3.2" width="7.4" height="7.4" rx="1.6" fill="currentColor" opacity="0.95"/><rect x="13.4" y="3.2" width="7.4" height="7.4" rx="1.6" fill="currentColor" opacity="0.7"/><rect x="3.2" y="13.4" width="7.4" height="7.4" rx="1.6" fill="currentColor" opacity="0.7"/><rect x="13.4" y="13.4" width="7.4" height="7.4" rx="1.6" fill="currentColor" opacity="0.5"/></svg>',
  tabShop: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8.2h14l-1.2 10.2H6.2L5 8.2Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.5 8.2V6.6A3.5 3.5 0 0 1 12 3.2 3.5 3.5 0 0 1 15.5 6.6v1.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  tabFind: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="6.2" stroke="currentColor" stroke-width="1.7"/><path d="M15.6 15.6 20 20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  tabMe: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8.2" r="3.1" stroke="currentColor" stroke-width="1.7"/><path d="M5.2 19c.6-3.3 3-5 6.8-5s6.2 1.7 6.8 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  tabActivity: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="6.4" width="16" height="13.4" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M8 4.4v4M16 4.4v4M4 10.6h16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="9" cy="15.2" r="1.15" fill="currentColor"/><circle cx="12" cy="15.2" r="1.15" fill="currentColor"/><circle cx="15" cy="15.2" r="1.15" fill="currentColor"/></svg>',
  invite: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="8.2" r="2.5" stroke="currentColor" stroke-width="1.7"/><path d="M4.4 17.2c.55-2.7 2.5-4.1 4.6-4.1s4.05 1.4 4.6 4.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="16.2" cy="8.6" r="2.1" stroke="currentColor" stroke-width="1.7"/><path d="M15.1 12.6c1.85.35 3.15 1.55 3.65 3.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
};

/* ---------------- real data readers (legacy DOM is the source of truth) ---------------- */
function readProfile() {
  const name = ($('#playerName')?.textContent || $('#p0PlayerName')?.textContent || '茶馆').trim();
  const meta = ($('#playerMeta')?.textContent || '').trim();
  const lv = (meta.match(/Lv\.?\s*(\d+)/i) || [])[1] || '';
  const coins = ($('#ingotBalance')?.textContent || $('#p0IngotBalance')?.textContent || '0').trim();
  return { name, lv, coins };
}
function levelTitle(lv) {
  const n = Number(lv) || 0;
  if (n >= 40) return '茶仙';
  if (n >= 25) return '茶师';
  if (n >= 10) return '茶客';
  return '新客';
}
export function tgPhotoUrl() {
  try { return window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url || ''; } catch (_) { return ''; }
}
/** Self avatar markup honouring the avatar flag (mascot art vs Telegram photo → initial fallback). */
export function selfAvatarHTML(name = '') {
  const mode = root.getAttribute('data-cg-avatar') || 'mascot';
  if (mode === 'tg') {
    const url = tgPhotoUrl();
    if (url) return `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
    return `<span class="cg-ava-initial">${esc((name || '茶').trim().charAt(0) || '茶')}</span>`;
  }
  return `<img src="${ASSET}avatar-1.webp" alt="">`;
}

/* ---------------- toast ---------------- */
let toastTimer = 0;
export function cgToast(text) {
  let t = $('#cgToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'cgToast';
    t.className = 'cg-toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 1800);
}

/* ---------------- lobby home ---------------- */
function gameButton(g) {
  const art = g.icon ? `${ASSET}${g.icon}.webp` : g.img;
  let attrs = '';
  if (g.side) attrs = `data-side-game="${g.side}"`;
  else if (g.action) attrs = `data-lobby-action="${g.action}"`;
  else if (g.poker) attrs = `data-cg-poker-entry="1" data-side-game="${CG_POKER_SIDE[cfg.poker] || 'texas'}"`;
  else if (g.cg) attrs = `data-cg-open="${g.cg}"`;
  else if (g.soon) attrs = `data-cg-soon="${esc(g.label)}"`;
  return `<button class="cg-game${g.soon ? ' is-soon' : ''}${g.img ? ' is-legacy-art' : ''}" type="button" ${attrs} data-cg-game="${g.key}">`
    + `<img class="cg-game-art" src="${art}" alt="" loading="lazy" decoding="async">`
    + `<span class="cg-game-name">${esc(g.label)}</span>${g.soon ? '<i class="cg-soon-tag">敬请期待</i>' : ''}</button>`;
}

function buildHome() {
  const p = readProfile();
  const el = document.createElement('div');
  el.className = 'cg-home';
  el.setAttribute('data-cg-home', 'v2');
  el.innerHTML = `
    <header class="cg-hero">
      <img class="cg-hero-art" src="${ASSET}hero-teahouse.webp" alt="" decoding="async">
      <div class="cg-hero-scrim" aria-hidden="true"></div>
      <div class="cg-hero-fade" aria-hidden="true"></div>
      <div class="cg-hud">
        <div class="cg-hud-row">
          <button class="cg-user" type="button" data-lobby-action="profile" aria-label="个人中心">
            <span class="cg-avatar" id="cgSelfAvatar">${selfAvatarHTML(p.name)}</span>
            <span class="cg-user-copy">
              <span class="cg-nickname" id="cgNickname">${esc(p.name)}</span>
              <span class="cg-level"><span class="cg-level-badge" id="cgLevelBadge"${p.lv ? '' : ' hidden'}>Lv.${esc(p.lv)}</span><span class="cg-level-name" id="cgLevelName">${levelTitle(p.lv)}</span></span>
            </span>
          </button>
          <div class="cg-hud-actions">
            <button class="cg-icon-btn" type="button" data-lobby-action="social" aria-label="消息">${ICON.msg}<span class="cg-badge" id="cgMsgBadge" hidden></span></button>
            <button class="cg-icon-btn" type="button" data-cg-open="settings" aria-label="设置">${ICON.gear}</button>
          </div>
        </div>
        <div class="cg-wallet">
          <div class="cg-chip" role="group" aria-label="金币">
            <span class="cg-chip-icon">${ICON.coin}</span>
            <span class="cg-chip-val" id="cgCoinBalance">${esc(p.coins)}</span>
            <button class="cg-chip-add" type="button" data-lobby-action="recharge" data-recharge-focus="ingot" aria-label="补给金币">${ICON.plus}</button>
          </div>
          <div class="cg-chip" role="group" aria-label="每日补给">
            <span class="cg-chip-icon">${ICON.gift}</span>
            <span class="cg-chip-val cg-chip-text">每日补给</span>
            <button class="cg-chip-add" type="button" data-lobby-action="activity" aria-label="领取每日补给">${ICON.plus}</button>
          </div>
        </div>
      </div>
    </header>
    <div class="cg-main">
      <div class="cg-cta-row">
        <button class="cg-quick-start" type="button" data-lobby-action="quick-doudizhu" data-room="novice" data-ddz-mode="classic">
          <span class="cg-quick-start-icon">${ICON.play}</span><span class="cg-quick-start-title">快速开始</span>
        </button>
        <button class="cg-yueju" type="button" data-lobby-action="social" aria-label="约局">
          <span class="cg-yueju-icon">${ICON.invite}</span><span class="cg-yueju-title">约局</span>
        </button>
      </div>
      <nav class="cg-games" aria-label="游戏列表">${CG_LOBBY_GAMES.map(gameButton).join('')}</nav>
    </div>`;
  return el;
}

function buildTabbar() {
  const nav = document.createElement('nav');
  nav.className = 'cg-tabbar';
  nav.setAttribute('aria-label', '底部导航');
  const tabs = [
    { label: '游戏', icon: ICON.tabGame, attr: 'data-lobby-action="home"', view: 'home' },
    { label: '活动中心', icon: ICON.tabActivity, attr: 'data-cg-open="huodong"', view: 'huodong' },
    { label: '发现', icon: ICON.tabFind, attr: 'data-lobby-action="activity"', view: 'activity' },
    { label: '我', icon: ICON.tabMe, attr: 'data-lobby-action="profile"', view: 'profile', dot: true },
  ];
  nav.innerHTML = tabs.map((t) => `<button class="cg-tab" type="button" ${t.attr} data-cg-tab="${t.view}">${t.icon}<span class="cg-tab-label">${t.label}</span>${t.dot ? '<span class="cg-dot" aria-hidden="true" hidden></span>' : ''}</button>`).join('');
  return nav;
}

function syncHome() {
  const p = readProfile();
  const set = (id, v) => { const n = document.getElementById(id); if (n && n.textContent !== v) n.textContent = v; };
  set('cgNickname', p.name);
  set('cgCoinBalance', p.coins);
  const badge = document.getElementById('cgLevelBadge');
  if (badge) { badge.hidden = !p.lv; set('cgLevelBadge', p.lv ? `Lv.${p.lv}` : ''); }
  set('cgLevelName', levelTitle(p.lv));
}

function syncTabs() {
  const shell = $('.lobby-shell');
  if (!shell) return;
  const cls = shell.className;
  let view = 'home';
  if (/lobby-view-activity|lobby-view-records/.test(cls)) view = 'activity';
  else if (/lobby-view-profile|lobby-view-wardrobe/.test(cls)) view = 'profile';
  if (document.getElementById('cgPanel-huodong')?.classList.contains('is-open')) view = 'huodong';
  document.querySelectorAll('.cg-tab').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-cg-tab') === view));
  const rooms = /lobby-view-rooms/.test(cls);
  root.classList.toggle('cg-in-rooms', rooms);
  root.classList.toggle('cg-in-home', /lobby-view-home/.test(cls));
}

/* ---------------- sheets: settings, 更多 (coming soon), 活动中心 ---------------- */
function openPanel(kind) {
  closePanels();
  let panel = document.getElementById(`cgPanel-${kind}`);
  if (!panel) {
    panel = document.createElement('div');
    panel.id = `cgPanel-${kind}`;
    panel.className = 'cg-sheet';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    document.body.appendChild(panel);
  }
  if (kind === 'settings') {
    const row = (name, label, opts) => `<div class="cg-set-row"><span>${label}</span><div class="cg-seg" data-cg-flag="${name}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${root.getAttribute(`data-cg-${name === 'ui' ? 'ui' : name}`) === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
    panel.innerHTML = `<div class="cg-sheet-card"><h2>设置</h2>
      ${row('avatar', '我的形象', [['mascot', '吉祥物'], ['tg', 'TG 头像']])}
      ${row('theme', '主题', [['dark', '夜色'], ['light', '日间']])}
      ${row('poker', '「扑克」入口', [['texas', '德州'], ['zhajinhua', '炸金花'], ['niuniu', '牛牛']])}
      ${row('ui', '界面版本', [['v2', '新版'], ['legacy', '旧版']])}
      <p class="cg-sheet-note">待定项开关 · 本机保存 · 也可用 ?cgAvatar= / ?cgTheme= / ?cgPoker= / ?cgui=</p>
      <div class="cg-sheet-actions"><button type="button" class="cg-btn cg-btn-glass" data-lobby-action="rules">玩法说明</button><button type="button" class="cg-btn cg-btn-gold" data-cg-close>完成</button></div></div>`;
  } else if (kind === 'more') {
    panel.innerHTML = `<div class="cg-sheet-card">
      <h2>更多玩法</h2>
      <nav class="cg-more-games" aria-label="待上线游戏">${CG_MORE_GAMES.map(gameButton).join('')}</nav>
      <p class="cg-sheet-note">即将上线 · 敬请期待</p>
      <div class="cg-sheet-actions"><button type="button" class="cg-btn cg-btn-gold" data-cg-close>关闭</button></div>
    </div>`;
  } else if (kind === 'huodong') {
    const card = (soon, action, ico, title, sub, go) => soon
      ? `<button type="button" class="cg-act-card is-soon" data-cg-soon="${title}"><span class="cg-act-ico" aria-hidden="true">${ico}</span><span class="cg-act-copy"><strong>${title}</strong><small>${sub}</small></span><span class="cg-act-tag">即将上线</span></button>`
      : `<button type="button" class="cg-act-card" data-lobby-action="${action}"><span class="cg-act-ico" aria-hidden="true">${ico}</span><span class="cg-act-copy"><strong>${title}</strong><small>${sub}</small></span><span class="cg-act-go">${go}</span></button>`;
    panel.innerHTML = `<div class="cg-sheet-card">
      <h2>活动中心</h2>
      <div class="cg-act-list">
        ${card(false, 'activity', '🎁', '每日补给', '影子金币 · 每日可领', '领取')}
        ${card(true, '', '📅', '每日签到', '连续签到领金币', '')}
        ${card(true, '', '🎀', '新手礼包', '新客专属奖励', '')}
        ${card(true, '', '🏆', '限时赛', '限时开赛 · 榜上有名', '')}
      </div>
      <p class="cg-sheet-note">除每日补给外均为预告 · 不涉及充值/提现</p>
      <div class="cg-sheet-actions"><button type="button" class="cg-btn cg-btn-gold" data-cg-close>关闭</button></div>
    </div>`;
  }
  panel.classList.add('is-open');
  syncTabs();
}
function closePanels() {
  document.querySelectorAll('.cg-sheet.is-open').forEach((p) => p.classList.remove('is-open'));
  syncTabs();
}

function applyFlag(name, v) {
  const storage = safeStorage();
  saveCgFlag(name, v, storage);
  if (name === 'ui') { location.reload(); return; }
  root.setAttribute(`data-cg-${name}`, v);
  cfg[name] = v;
  if (name === 'avatar') { const a = $('#cgSelfAvatar'); if (a) a.innerHTML = selfAvatarHTML(readProfile().name); }
  if (name === 'poker') {
    document.querySelectorAll('[data-cg-poker-entry]').forEach((b) => b.setAttribute('data-side-game', CG_POKER_SIDE[v] || 'texas'));
  }
}

/* ---------------- click router (capture phase so legacy nav doesn't eat cg-only buttons) ---------------- */
function onClick(e) {
  const t = e.target instanceof Element ? e.target : null;
  if (!t) return;
  const seg = t.closest('.cg-seg [data-v]');
  if (seg) {
    const name = seg.parentElement.getAttribute('data-cg-flag');
    seg.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === seg));
    applyFlag(name, seg.getAttribute('data-v'));
    e.preventDefault(); e.stopPropagation();
    return;
  }
  if (t.closest('[data-cg-close]') || (t.classList.contains('cg-sheet'))) {
    closePanels(); e.preventDefault(); e.stopPropagation(); return;
  }
  if (t.closest('.cg-sheet [data-lobby-action]')) closePanels();
  const soon = t.closest('[data-cg-soon]');
  if (soon) { cgToast(`${soon.getAttribute('data-cg-soon')} · 敬请期待`); e.preventDefault(); e.stopPropagation(); return; }
  const open = t.closest('[data-cg-open]');
  if (open) {
    const what = open.getAttribute('data-cg-open');
    e.preventDefault(); e.stopPropagation();
    if (what === 'xiangqi') mountXiangqiShell({ asset: ASSET, profile: readProfile(), avatarHTML: selfAvatarHTML, toast: cgToast });
    else openPanel(what);
    return;
  }
  if (t.closest('.cg-tab')) closePanels();
}

/* ---------------- mount ---------------- */
function mount() {
  if (cfg.ui !== 'v2') return;
  const homeApp = $('.home-app');
  if (homeApp && !$('.cg-home', homeApp)) homeApp.insertBefore(buildHome(), homeApp.firstChild);
  const shell = $('.lobby-shell');
  if (shell && !$('.cg-tabbar')) shell.appendChild(buildTabbar());
  document.addEventListener('click', onClick, true);
  const obs = new MutationObserver(() => { syncHome(); });
  ['#playerName', '#ingotBalance', '#playerMeta', '#p0IngotBalance'].forEach((s) => {
    const n = $(s);
    if (n) obs.observe(n, { childList: true, characterData: true, subtree: true });
  });
  if (shell) new MutationObserver(syncTabs).observe(shell, { attributes: true, attributeFilter: ['class'] });
  syncHome();
  syncTabs();
  decorateTables({ asset: ASSET, avatarHTML: selfAvatarHTML, readProfile });
  mountTableV2();
  mountP0({ asset: ASSET, avatarHTML: selfAvatarHTML });
  mountGuandan({ asset: ASSET, avatarHTML: selfAvatarHTML, readProfile });
  window.__chaguanV2 = { config: { ...cfg }, choices: CG_CHOICES, setFlag: applyFlag, openXiangqi: () => mountXiangqiShell({ asset: ASSET, profile: readProfile(), avatarHTML: selfAvatarHTML, toast: cgToast }), toast: cgToast };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
else mount();
