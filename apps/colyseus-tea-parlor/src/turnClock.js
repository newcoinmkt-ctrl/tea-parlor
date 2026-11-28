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

export function onClockTimeout(table, expectedKey, trusteeOnTimeout = true) {
  if (!expectedKey || expectedKey !== table.turnKey) return false;
  const seat = table.turnSeat;
  if (!table.isWaitingHuman(seat)) return false;
  const s = table.seats[seat];
  if (!s) return false;
  if (trusteeOnTimeout) {
    s.trustee = true;
    s.fullTrustee = true;
    s.timeoutTrustee = true;
  }
  table.lastAuto = { seat, kind: 'timeout_trustee' };
  table.driveTimeout(seat);
  return true;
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
