/**
 * P0-05 · 断线重连提示条状态（纯函数，无 DOM）。对齐设计 doudizhu-reconnect.html：
 *   reconnecting → 顶部警示条「网络不稳定，正在重连…」+ 倒计时（到托管）
 *   restored     → 顶部绿色条「已恢复连接」，restoredBannerMs 后消失
 *   trustee-self → 底部「托管中 · 系统正在代你出牌」+ 取消托管
 *   opp-offline  → toast「X 掉线，系统已托管」+ 该座位 offtag
 */

/**
 * @param {{net?:{status:string, since:number, restoredAt?:number}, room?:object, now?:number, rules?:object, names?:string[]}} o
 */
export function bannerStateFrom({ net = null, room = null, now = Date.now(), rules = {}, names = [], myTurn = false } = {}) {
  // Ed: 18s 仅是「重连中」提示条的展示时长（bannerSeconds）；断线绝不判负，座位保留到本局结束（服务端托管代打）
  const bannerMs = (Number(rules.bannerSeconds) || 18) * 1000;
  const restoredBannerMs = Number(rules.restoredBannerMs) || 2000;
  const out = { top: null, trusteeRow: false, offlineSeats: [], toast: null, actionsOff: false };
  const myTrustee = Boolean(room && (room.myFullTrustee || room.myTimeoutTrustee || room.myTrustee));
  if (net?.status === 'reconnecting') {
    const left = Math.max(0, Math.ceil((bannerMs - (now - (net.since ?? now))) / 1000));
    if (left > 0) {
      out.top = { kind: 'warn', spin: true, title: '重连中…', text: '网络不稳 · 牌局继续，系统会暂时代你出牌', countdown: left };
      out.actionsOff = true;
    } else {
      out.top = { kind: 'info', robot: true, title: '仍在重连', text: '座位已保留至本局结束 · 系统正在代你出牌' };
      out.trusteeRow = true;
    }
  } else if (net?.status === 'lost') {
    out.top = { kind: 'warn', title: '连接已断开', text: '座位已保留 · 系统托管中 · 点「返回」后可重进牌桌' };
    out.trusteeRow = true;
  } else if (net?.status === 'restored' && now - (net.restoredAt || 0) < restoredBannerMs) {
    out.top = { kind: 'ok', check: true, title: '已重连', text: myTurn ? '牌局已同步 · 轮到你出牌' : '牌局已同步' };
  }
  if (myTrustee && net?.status !== 'reconnecting') out.trusteeRow = true;
  const off = Array.isArray(room?.offlineSeats) ? room.offlineSeats : [];
  out.offlineSeats = off.map((x, i) => (x && i !== 0 ? i : -1)).filter((i) => i > 0);
  if (out.offlineSeats.length && !out.top) {
    const nm = names[out.offlineSeats[0]] || '牌友';
    out.toast = `${nm} 掉线，已托管`;
  }
  return out;
}

/**
 * Reconnect backoff schedule (ms) — bounded by the seat-hold window (reconnect.holdSeatSeconds, default 1h):
 * disconnect never forfeits, so we keep trying (≤5s apart) until the server's reservation would expire.
 */
export function reconnectDelays(windowMs = 3600000) {
  const out = [];
  let total = 0;
  let d = 500;
  while (total + d <= windowMs && out.length < 800) {
    out.push(d);
    total += d;
    d = Math.min(d * 2, 5000);
  }
  return out;
}

/** Close codes that mean "user/server ended it on purpose" (no auto-reconnect). */
export function isConsentedClose(code) {
  const c = Number(code);
  return c === 1000 || c === 4000;
}
