/**
 * 茶馆 P0 · 中央规则配置（待核实 / 待 Ed 拍板的数值统一在此）
 *
 * - 纯数据 + 纯函数，服务端（apps/colyseus-tea-parlor）与 H5（/vendor/common/tea-rules.js）共用。
 * - 默认值 = P0 设计稿 /workspace/chaguan-ui/p0/ 中的占位值（见每项注释 `src:`）。
 * - 服务端覆盖：环境变量 TEA_RULES_JSON='{"ddz":{"playSeconds":12}}'（深合并）。
 * - 客户端覆盖（仅调试/预览，非权威）：localStorage tp_rules_json 或 ?rules=<urlencoded json>。
 * 文档：docs/p0-rules-config.md
 */
export const TEA_RULES_DEFAULTS = Object.freeze({
  ddz: Object.freeze({
    /** 叫分时长（秒）· Ed 2026-11-28 定：15 */
    bidSeconds: 15,
    /** 跟牌（需压上家）时长（秒）· Ed 定：15 */
    playSeconds: 15,
    /** 首出（自由出牌）时长（秒）· Ed 定：20 */
    leadSeconds: 20,
    /** 连续超时 N 次才进入托管（第 1 次仅自动出牌/不出，不托管）· Ed 定：2 */
    timeoutsToTrustee: 2,
    /**
     * 全不叫 · Ed 定：先重发（最多 maxRedeals 次）；重发用尽后仍全不叫 → 首叫者以 1 分当地主。
     *  allPassPolicy: 'redeal' | 'starter_landlord'（直接首叫者 1 分当地主，不重发）
     *  allPassFinal : 重发用尽后的处理 'starter_landlord'（默认）| 'draw'（流局，不计输赢）
     * 口径：maxRedeals=2 表示最多重发 2 次；第 3 副牌仍全不叫 → 首叫者地主。
     * 若要「连续 2 次全不叫即首叫者地主」，把 maxRedeals 改成 1。
     */
    allPassPolicy: 'redeal',
    maxRedeals: 2,
    allPassFinal: 'starter_landlord',
    /** 封顶倍数（每位农民份的倍数上限）· Ed 定：普通场 64×，新手场 32×；0 = 不封顶 */
    capMultiple: 64,
    capMultipleNovice: 32,
    /** 超时后是否进入托管（连续 timeoutsToTrustee 次） */
    trusteeOnTimeout: true,
    /** 剩最后 1 张且能出时自动出（S1） */
    autoPlayLastCard: true,
    /** AI 座位携带筹码（用于「积分最小化」裁剪）；0 = 不限 */
    aiCarry: 0,
    /**
     * 场次（Ed 定）：新手 / 初级 / 中级 / 高级 四档，底分 10 / 50 / 200 / 1000。
     * entryMin ≈ 底分 × 100；新手无下限，但有「入场/携带上限」entryMax（默认 5000，可配）。
     * id 沿用旧键：classic = 初级。friend = 好友房（保留）。
     */
    rooms: Object.freeze({
      novice: Object.freeze({ label: '新手', base: 10, entryMin: 0, entryMax: 5000 }),
      classic: Object.freeze({ label: '初级', base: 50, entryMin: 5000, entryMax: 0 }),
      mid: Object.freeze({ label: '中级', base: 200, entryMin: 20000, entryMax: 0 }),
      high: Object.freeze({ label: '高级', base: 1000, entryMin: 100000, entryMax: 0 }),
      friend: Object.freeze({ label: '好友房', base: 100, entryMin: 1000, entryMax: 0 }),
    }),
  }),
  gd: Object.freeze({
    /** 掼蛋出牌时长（秒）· 15 */
    playSeconds: 15,
    /** 还贡时长（秒）· Ed 定：15（服务端进贡属 P1，校验函数已就绪） */
    tributeSeconds: 15,
    timeoutsToTrustee: 2,
    trusteeOnTimeout: true,
    /** 双下升级数 · Ed 定：3（联机与单机/离线都读此值） */
    doubleDownLevels: 3,
    /** 单下（头游+三游）升级数 / 头游+末游升级数 */
    singleDownLevels: 2,
    endDownLevels: 1,
    /**
     * 还贡限制 · Ed 定「只能还 10 以下」→ 按点数 ≤ 10（含 10）：
     *  'le10' = 点数 2–10（默认）| 'lt10' = 点数 2–9 | 'any' = 不限
     * 大小王 / J Q K A 不可还贡。
     */
    tributeReturnLimit: 'le10',
  }),
  mj: Object.freeze({
    /** 麻将出牌时长（秒）· 现网口径，未改（推倒胡规则不变，血流属 P1） */
    playSeconds: 15,
    timeoutsToTrustee: 2,
    trusteeOnTimeout: true,
  }),
  match: Object.freeze({
    /** 匹配最长等待（毫秒），≤3000 · src: p0/matching「最长等待 3 秒」 */
    maxWaitMs: 3000,
    /** 补位角色名（茶馆自有角色） */
    fillName: '茶馆小二',
  }),
  reconnect: Object.freeze({
    /** 断线后多久进入系统托管代打（毫秒）· 断线绝不判负 */
    trusteeAfterMs: 30000,
    /** 0 = 断线永不判负（Ed 定）；>0 = 旧行为：超过该毫秒数未回来判负 */
    forfeitAfterMs: 0,
    /** 断线时座位保留（秒）：保留到本手结束，由托管代打；超时仅停止「同连接恢复」，不判负 */
    holdSeatSeconds: 3600,
    /** 「重连中」横幅最长展示秒数（仅展示，不影响规则）· Ed 定：18 */
    bannerSeconds: 18,
    /** 「已重连」绿条自动收起（毫秒）· src: p0/doudizhu-reconnect */
    restoredBannerMs: 2000,
  }),
  ads: Object.freeze({
    /** 广告只允许两处（Ed 定）：牌桌毡面中央水印 + 牌背；不弹窗、不遮挡操作区 */
    tableCenterWatermark: true,
    cardBack: true,
    /** 结算页 / 匹配页 / 灯牌 / 服装位等一律关闭（广告位系统保留，仅摆位关闭） */
    settlementSlot: 'off',
    matchingSlot: 'off',
  }),
});

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

function deepClone(v) {
  if (!isObj(v)) return v;
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = deepClone(x);
  return o;
}

export function mergeRules(base, over) {
  const out = deepClone(base);
  if (!isObj(over)) return out;
  for (const [k, v] of Object.entries(over)) {
    if (!(k in base)) continue; // unknown keys ignored (typo safety)
    if (isObj(base[k]) && isObj(v)) out[k] = mergeRules(base[k], v);
    else if (typeof v === typeof base[k]) out[k] = v;
  }
  return out;
}

/** Resolve rules from defaults + optional JSON override (string or object). Never throws. */
export function resolveTeaRules(override) {
  let o = override;
  if (typeof o === 'string' && o.trim()) {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  const r = mergeRules(TEA_RULES_DEFAULTS, o || null);
  // hard guards
  r.match = { ...r.match, maxWaitMs: Math.min(3000, Math.max(500, Number(r.match.maxWaitMs) || 3000)) };
  for (const g of ['ddz', 'gd', 'mj']) {
    const x = { ...r[g] };
    for (const k of ['bidSeconds', 'playSeconds', 'leadSeconds']) {
      if (k in x) x[k] = Math.min(120, Math.max(5, Math.floor(Number(x[k]) || TEA_RULES_DEFAULTS[g][k])));
    }
    r[g] = x;
  }
  r.ddz.capMultiple = Math.max(0, Math.floor(Number(r.ddz.capMultiple) || 0));
  r.ddz.capMultipleNovice = Math.max(0, Math.floor(Number(r.ddz.capMultipleNovice) || 0));
  if (!['starter_landlord', 'redeal'].includes(r.ddz.allPassPolicy)) r.ddz.allPassPolicy = 'redeal';
  if (!['starter_landlord', 'draw'].includes(r.ddz.allPassFinal)) r.ddz.allPassFinal = 'starter_landlord';
  r.ddz.maxRedeals = Math.min(10, Math.max(0, Math.floor(Number(r.ddz.maxRedeals) || 0)));
  for (const g of ['ddz', 'gd', 'mj']) r[g].timeoutsToTrustee = Math.min(10, Math.max(1, Math.floor(Number(r[g].timeoutsToTrustee) || 2)));
  if (!['le10', 'lt10', 'any'].includes(r.gd.tributeReturnLimit)) r.gd.tributeReturnLimit = 'le10';
  r.gd.tributeSeconds = Math.min(120, Math.max(5, Math.floor(Number(r.gd.tributeSeconds) || 15)));
  r.gd.doubleDownLevels = Math.min(8, Math.max(1, Math.floor(Number(r.gd.doubleDownLevels) || 3)));
  r.reconnect.forfeitAfterMs = Math.max(0, Math.floor(Number(r.reconnect.forfeitAfterMs) || 0));
  return r;
}

/** 房间定义（底分 / 准入 / 上限 / 封顶）· roomKey 未知 → 回落 friend 之外的新手档 */
export function ddzRoomDef(rules, roomKey) {
  const r = rules?.ddz?.rooms?.[roomKey] || rules?.ddz?.rooms?.novice;
  return { id: rules?.ddz?.rooms?.[roomKey] ? roomKey : 'novice', ...r };
}

/** 该房间的封顶倍数（新手 32×，其余 64×；0 = 不封顶） */
export function ddzCapMultiple(rules, roomKey) {
  return roomKey === 'novice' ? rules.ddz.capMultipleNovice : rules.ddz.capMultiple;
}

/** 携带筹码上限：新手有 entryMax；其余无上限（null） */
export function ddzCarryCap(rules, roomKey) {
  const d = ddzRoomDef(rules, roomKey);
  return d.entryMax > 0 ? d.entryMax : null;
}

/** 掼蛋还贡校验（纯函数）：card = {rank,suit}；limit 取 gd.tributeReturnLimit */
export function validateTributeReturn(card, limit = 'le10') {
  if (!card || !Number.isFinite(Number(card.rank))) return { ok: false, reason: 'no_card' };
  const rank = Number(card.rank);
  if (rank >= 16) return { ok: false, reason: 'joker_not_returnable' };
  if (limit === 'any') return { ok: true };
  const max = limit === 'lt10' ? 9 : 10;
  if (rank < 2 || rank > max) return { ok: false, reason: 'invalid_return_rank' };
  return { ok: true };
}

/** 掼蛋升级数（双下读配置，不再硬编码） */
export function gdLevelsFor(pattern, rules) {
  const g = rules?.gd || TEA_RULES_DEFAULTS.gd;
  if (pattern === 'double_down') return g.doubleDownLevels;
  if (pattern === 'one_three') return g.singleDownLevels;
  if (pattern === 'one_four') return g.endDownLevels;
  return 1;
}

/** Server helper: env TEA_RULES_JSON. */
export function teaRulesFromEnv(env = (typeof process !== 'undefined' ? process.env : {})) {
  return resolveTeaRules(env?.TEA_RULES_JSON || null);
}
