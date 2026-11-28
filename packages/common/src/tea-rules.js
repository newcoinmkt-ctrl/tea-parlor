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
    /** 叫分时长（秒） · src: p0/doudizhu-bidding 闹钟 20 · 待核实 V-20 */
    bidSeconds: 20,
    /** 出牌时长（秒） · src: p0/doudizhu-reconnect 闹钟 15 · 待核实 V-20 */
    playSeconds: 15,
    /** 首出（自由出牌）超时时长（秒）；默认与 playSeconds 相同 */
    leadSeconds: 15,
    /**
     * 全不叫处理 · 待核实 V-01
     *  'starter_landlord' = 首叫者 1 分当地主（S1，默认）
     *  'redeal'           = 重发，maxRedeals 次后仍全不叫 → 流局（S2）
     */
    allPassPolicy: 'starter_landlord',
    maxRedeals: 2,
    /** 封顶倍数（每位农民份的倍数上限）；0 = 不封顶 · src: p0 结算稿未出现封顶 · 待核实 V-05 */
    capMultiple: 0,
    /** 超时后是否自动进入托管（S1 口径：叫分/出牌超时 → 托管） */
    trusteeOnTimeout: true,
    /** 剩最后 1 张且能出时自动出（S1） */
    autoPlayLastCard: true,
    /** AI 座位携带筹码（用于「积分最小化」裁剪）；0 = 不限 */
    aiCarry: 0,
    /** 场次准入（金币）· src: tables/room-select 新手 1,000 / 初级 5,000 / 普通 2万 / 中级 10万 / 高级 40万 / 顶级 200万 · 待核实 V-18 */
    roomEntryMin: Object.freeze({
      novice: 1000, classic: 5000, friend: 1000, normal: 20000, mid: 100000, high: 400000, top: 2000000,
    }),
  }),
  gd: Object.freeze({
    /** 掼蛋出牌时长（秒）· src: p0/guandan-playing 闹钟 15 */
    playSeconds: 15,
    trusteeOnTimeout: true,
    /** 双下升级数 · src: p0/settlement-guandan「升 3 级 双下」· 待核实 V-17（3 或 4） */
    doubleDownLevels: 3,
    /** 单下（头游+三游）升级数 / 头游+末游升级数 */
    singleDownLevels: 2,
    endDownLevels: 1,
    /** 还贡限制（P1-05 进贡用；P0 仅登记）· src: p0/guandan-tribute · 'any' | 'le10' · 待核实 V-17 */
    tributeReturnLimit: 'le10',
  }),
  mj: Object.freeze({
    /** 麻将出牌时长（秒）· 现网 mj-countdown 10s；P0 稿未给值 · 待核实 */
    playSeconds: 15,
    trusteeOnTimeout: true,
  }),
  match: Object.freeze({
    /** 匹配最长等待（毫秒），≤3000 · src: p0/matching「最长等待 3 秒」 */
    maxWaitMs: 3000,
    /** 补位角色名（茶馆自有角色） */
    fillName: '茶馆小二',
  }),
  reconnect: Object.freeze({
    /** 断线后多久进入系统托管（毫秒）· 现网 TRUSTEE_MS */
    trusteeAfterMs: 30000,
    /** 断线保留时长（毫秒），超时按托管结算 · 现网 FORFEIT_MS */
    forfeitAfterMs: 60000,
    /** 「已重连」绿条自动收起（毫秒）· src: p0/doudizhu-reconnect「2 秒后自动收起」 */
    restoredBannerMs: 2000,
  }),
  ads: Object.freeze({
    /** 结算页保留广告位（H2）。位置待定 · 'top-right' | 'bottom' | 'off' */
    settlementSlot: 'top-right',
    /** 匹配浮层广告位（P0 稿无；默认关） */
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
  if (!['starter_landlord', 'redeal'].includes(r.ddz.allPassPolicy)) r.ddz.allPassPolicy = 'starter_landlord';
  return r;
}

/** Server helper: env TEA_RULES_JSON. */
export function teaRulesFromEnv(env = (typeof process !== 'undefined' ? process.env : {})) {
  return resolveTeaRules(env?.TEA_RULES_JSON || null);
}
