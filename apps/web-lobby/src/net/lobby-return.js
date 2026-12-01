/**
 * P0-07 · 返回大厅后 Tab 状态保持：牌桌只能从「游戏」Tab（首页或某游戏的场次页）进入，
 * 所以返回时回到进入前的那个页面（home 或 rooms+gameType），而不是一律回首页。
 */
const TABLE_ENTRY_VIEWS = new Set(['home', 'rooms', 'games']);

export function lobbyReturnTarget(last) {
  if (!last || !TABLE_ENTRY_VIEWS.has(last.view)) return { view: 'home', gameType: null };
  return { view: last.view, gameType: last.view === 'rooms' ? (last.gameType || null) : null };
}
