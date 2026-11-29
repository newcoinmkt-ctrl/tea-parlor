/**
 * 茶馆 UI v2 (chaguan-ui v2) — single switchboard for pending product decisions.
 *
 * Every flag resolves in this order: URL query → localStorage → DEFAULTS.
 *   ?cgui=v2|legacy          whole v2 skin on/off               (localStorage tp_cg_ui)
 *   ?cgAvatar=mascot|tg      self avatar: mascot art vs Telegram photo (tp_cg_avatar)
 *   ?cgTheme=dark|light      colour theme                        (tp_cg_theme)
 *   ?cgPoker=texas|zhajinhua|niuniu   what the lobby 「扑克」 icon opens (tp_cg_poker)
 * A query value is persisted so it survives Telegram reloads; `?cgReset=1` clears all.
 *
 * Pure module (no DOM at import) so node tests can import it.
 */
export const CG_DEFAULTS = Object.freeze({
  ui: 'v2',
  avatar: 'mascot',
  theme: 'dark',
  poker: 'texas',
});

export const CG_CHOICES = Object.freeze({
  ui: ['v2', 'legacy'],
  avatar: ['mascot', 'tg'],
  theme: ['dark', 'light'],
  poker: ['texas', 'zhajinhua', 'niuniu'],
});

const QUERY_KEYS = { ui: 'cgui', avatar: 'cgAvatar', theme: 'cgTheme', poker: 'cgPoker' };
const STORE_KEYS = { ui: 'tp_cg_ui', avatar: 'tp_cg_avatar', theme: 'tp_cg_theme', poker: 'tp_cg_poker' };

/** Main lobby grid (live games + 更多). `side` = data-side-game, `cg` = data-cg-open. */
export const CG_LOBBY_GAMES = Object.freeze([
  { key: 'texas', label: '德州扑克', icon: 'icon-poker', side: 'texas' },
  { key: 'doudizhu', label: '斗地主', icon: 'icon-doudizhu', side: 'doudizhu' },
  { key: 'mahjong', label: '麻将', icon: 'icon-majiang', side: 'mahjong' },
  { key: 'xiangqi', label: '象棋', icon: 'icon-xiangqi', cg: 'xiangqi' },
  { key: 'guandan', label: '掼蛋', icon: 'icon-shengji', side: 'guandan' },
  { key: 'niuniu', label: '牛牛', img: './public/assets/home/icon-niuniu.png', side: 'niuniu' },
  { key: 'zhajinhua', label: '炸金花', img: './public/assets/home/icon-zjh.png', side: 'zhajinhua' },
  { key: 'blackjack', label: '二十一点', img: './public/assets/home/icon-blackjack.png', side: 'blackjack' },
  { key: 'more', label: '更多', img: './public/assets/home/icon-real.png', cg: 'more' },
]);

/** Coming-soon games, shown only inside the 「更多」 sheet. */
export const CG_MORE_GAMES = Object.freeze([
  { key: 'paodekuai', label: '跑得快', icon: 'icon-paodekuai', soon: true },
  { key: 'wuziqi', label: '五子棋', icon: 'icon-wuziqi', soon: true },
  { key: 'bisai', label: '比赛', icon: 'icon-bisai', soon: true },
]);

export const CG_POKER_SIDE = Object.freeze({ texas: 'texas', zhajinhua: 'zhajinhua', niuniu: 'niuniu' });

function pick(name, raw) {
  const v = String(raw ?? '').trim();
  return CG_CHOICES[name].includes(v) ? v : null;
}

/** Resolve flags. `search` like location.search; `storage` like localStorage (optional). */
export function resolveCgConfig({ search = '', storage = null, persist = true } = {}) {
  const q = new URLSearchParams(search || '');
  if (q.get('cgReset') === '1' && storage) {
    Object.values(STORE_KEYS).forEach((k) => { try { storage.removeItem(k); } catch (_) { /* ignore */ } });
  }
  const out = {};
  for (const name of Object.keys(CG_DEFAULTS)) {
    const fromQ = pick(name, q.get(QUERY_KEYS[name]));
    let fromS = null;
    try { fromS = storage ? pick(name, storage.getItem(STORE_KEYS[name])) : null; } catch (_) { fromS = null; }
    out[name] = fromQ || fromS || CG_DEFAULTS[name];
    if (fromQ && persist && storage) {
      try { storage.setItem(STORE_KEYS[name], fromQ); } catch (_) { /* ignore */ }
    }
  }
  return out;
}

export function saveCgFlag(name, value, storage) {
  const v = pick(name, value);
  if (!v || !storage) return false;
  try { storage.setItem(STORE_KEYS[name], v); return true; } catch (_) { return false; }
}

export const CG_STORE_KEYS = STORE_KEYS;
export const CG_QUERY_KEYS = QUERY_KEYS;
