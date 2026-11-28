/**
 * P0-04 · generic server turn clock for GD / MJ tables.
 * Table supplies: currentTurn() → { seat, key } | null ; isWaitingHuman(seat) ; seats[] ; driveTimeout(seat)
 * Timeout policy (GD/MJ): 超时 → 进入托管，系统 AI 代打本手（可一键取消托管）。
 */
export function syncClock(table, seconds) {
  const cur = table.currentTurn?.();
  if (!cur || cur.seat == null || cur.seat < 0) {
    table.turnKey = null; table.turnDeadline = 0; table.turnSeconds = 0; table.turnSeat = -1;
    return null;
  }
  if (cur.key !== table.turnKey) {
    table.turnKey = cur.key;
    table.turnSeat = cur.seat;
    table.turnSeconds = seconds;
    table.turnDeadline = table.now() + seconds * 1000;
  }
  return { key: table.turnKey, seat: table.turnSeat, seconds: table.turnSeconds, deadline: table.turnDeadline };
}

export function onClockTimeout(table, expectedKey, trusteeOnTimeout = true, timeoutsToTrustee = 2) {
  if (!expectedKey || expectedKey !== table.turnKey) return false;
  const seat = table.turnSeat;
  if (!table.isWaitingHuman(seat)) return false;
  const s = table.seats[seat];
  if (!s) return false;
  // Ed: 连续 N 次超时（默认 2）才托管；第 1 次仅由系统代打这一手（oneShot），座位仍由本人操作
  s.timeoutStreak = (s.timeoutStreak || 0) + 1;
  if (trusteeOnTimeout && s.timeoutStreak >= timeoutsToTrustee) {
    s.trustee = true;
    s.fullTrustee = true;
    s.timeoutTrustee = true;
  } else {
    s.oneShot = true;
  }
  table.lastAuto = { seat, kind: s.timeoutTrustee ? 'timeout_trustee' : 'timeout_auto' };
  try { table.driveTimeout(seat); } finally { s.oneShot = false; }
  return true;
}

/** Human acted themselves → the consecutive-timeout streak resets. */
export function resetTimeoutStreak(table, seat) {
  const s = table.seats?.[seat];
  if (s) s.timeoutStreak = 0;
}

/** Room helper: arm a wall-clock setTimeout for the current table turn. */
export function armRoomClock(room, getClock, onFire) {
  const t = getClock();
  if (!t) { clearRoomClock(room); return; }
  if (room._turnTimerKey === t.key && room._turnTimerHandle) return;
  clearRoomClock(room);
  room._turnTimerKey = t.key;
  room._turnTimerHandle = setTimeout(() => {
    room._turnTimerHandle = null;
    try { onFire(t.key); } catch (e) { console.warn('[colyseus] turn clock', e?.message || e); }
  }, Math.max(0, t.deadline - Date.now()) + 150);
}

export function clearRoomClock(room) {
  if (room._turnTimerHandle) clearTimeout(room._turnTimerHandle);
  room._turnTimerHandle = null;
  room._turnTimerKey = null;
}
