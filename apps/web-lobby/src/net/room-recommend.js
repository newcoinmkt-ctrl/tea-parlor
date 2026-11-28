/**
 * P0-06 · 场次推荐：「当前金币可进 N 个场次」+ 自动推荐（可进的最高场；都进不了时推荐最低场并提示补给）。
 * @param {{id:string,minEntry:number,maxEntry?:number}[]} rooms ordered low → high
 * @param {number} balance
 */
export function recommendRoom(rooms = [], balance = 0) {
  const bal = Number(balance) || 0;
  const enterable = rooms.filter((r) => bal >= (Number(r.minEntry) || 0));
  if (!enterable.length) return { id: rooms[0]?.id || null, enterable: 0, affordable: false };
  // 优先「门槛 ≤ 余额 ≤ 上限」的场次（JJ 推荐口径），否则取可进的最高场
  const fit = enterable.filter((r) => !r.maxEntry || bal <= r.maxEntry);
  const pick = (fit.length ? fit : enterable)[(fit.length ? fit : enterable).length - 1];
  return { id: pick.id, enterable: enterable.length, affordable: true };
}
