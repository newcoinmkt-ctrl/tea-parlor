# P0 规则配置（tea-rules）· Ed 定档版

所有可调数值集中在 `packages/common/src/tea-rules.js` 的 `TEA_RULES_DEFAULTS`。**默认值 = Ed 已拍板的值**；一切仍可配置，改值只需覆盖，不改代码。

- **服务端（权威）**：环境变量 `TEA_RULES_JSON`（深合并，未知键 / 类型不符的键忽略），例如
  `TEA_RULES_JSON='{"ddz":{"capMultipleNovice":16,"rooms":{"novice":{"label":"新手","base":10,"entryMin":0,"entryMax":8000}}}}'`
- **H5 预览（非权威，仅调试）**：`?rules=<urlencoded JSON>` 或 `localStorage.tp_rules_json`；运行时可在 `window.__teaRules` 查看。离线/人机局与联机共用同一份（`TEA_RULES`）。
- 护栏：秒数夹在 5–120；`match.maxWaitMs` 夹在 500–3000；`timeoutsToTrustee` 夹在 1–10；`maxRedeals` 0–10；`doubleDownLevels` 1–8；非法枚举值回落到默认。

## 默认值（Ed 定）

| 键 | 默认 | 说明 | 生效位置 |
|---|---|---|---|
| ddz.bidSeconds | 15 | 叫分 15s | 服务端 turn clock + 本地 `armDdzTurnClock` |
| ddz.leadSeconds | 20 | 首出（领出）20s | 同上（`ddzClockSpec` / `syncTurnClock`） |
| ddz.playSeconds | 15 | 跟牌 15s | 同上 |
| gd.tributeSeconds | 15 | 还贡 15s（服务端进贡流程属 P1，时长已登记） | — |
| gd.playSeconds | 15 | 掼蛋出牌 15s | GdTable clock |
| mj.playSeconds | 15 | 麻将出牌 15s（P0 稿未给值，沿用） | MjTable clock |
| ddz/gd/mj.timeoutsToTrustee | 2 | **连续** 2 次超时才托管；第 1 次只由系统代打这一手（叫分=不叫 / 首出=最小单 / 跟牌=不出），仍由本人操作。本人亲自操作一次即清零连续计数 | `turnClock.onClockTimeout`、本地 `onDdzLocalTimeout` |
| ddz.trusteeOnTimeout / gd.* / mj.* | true | 超时托管总开关 | 同上 |
| ddz.allPassPolicy | `redeal` | 全不叫 → 重发 | 引擎 + 服务端 + 本地 |
| ddz.maxRedeals | 2 | 最多重发 2 次 | 同上 |
| ddz.allPassFinal | `starter_landlord` | 重发 2 次后仍无人叫：**第一个叫分的人当地主、底分 1**；可配为 `draw`（流局 0 分，旧行为） | 同上 |
| ddz.capMultiple | 64 | 普通场封顶 64× | `ddzCapMultiple()` → 服务端 + 本地结算 |
| ddz.capMultipleNovice | 32 | 新手场封顶 32× | 同上 |
| ddz.rooms.novice | 新手 · 底分 10 · 入场下限 0 · **携带上限 entryMax 5000** | 新手无入场门槛，但携带/入场有上限（可配） | 服务端 `ROOMS_META`、`_clampCarry`；客户端 `ROOMS`、`ddzCarryOf()` |
| ddz.rooms.classic | 初级 · 底分 50 · 入场 ≥ 5,000 | 入场 ≈ 底分×100 | 同上 |
| ddz.rooms.mid | 中级 · 底分 200 · 入场 ≥ 20,000 | | |
| ddz.rooms.high | 高级 · 底分 1000 · 入场 ≥ 100,000 | | |
| ddz.rooms.friend | 好友房 · 底分 100 · 入场 ≥ 1,000 | 保持可用 | |
| ddz.aiCarry | 0 | AI 携带上限（积分最小化），0 = 不限 | 结算 |
| gd.doubleDownLevels | 3 | 双下升 3 级；**离线/人机掼蛋同样读取此值**（不再硬编码 3） | guandan-engine `levels` → 服务端 `GdTable`、本地 `createGuanDanTable` |
| gd.singleDownLevels / endDownLevels | 2 / 1 | 1+3 / 1+4 | 同上 |
| gd.tributeReturnLimit | `le10` | 还贡只能还 ≤10 的牌（见下） | `validateTributeReturn()` |
| reconnect.forfeitAfterMs | 0 | **0 = 断线绝不判负**：座位保留到本局结束，托管代打 | 房间 `onLeave` |
| reconnect.holdSeatSeconds | 3600 | 服务端为断线座位保留重连名额的时长（1h，本局结算时即释放） | `allowReconnection` + 客户端自动重连窗口 |
| reconnect.trusteeAfterMs | 30000 | 断线多久后由托管代打（座位不丢） | 房间托管计时 |
| reconnect.bannerSeconds | 18 | **仅**是「重连中」提示条的展示倒计时，与判负/托管无关 | `bannerStateFrom` |
| reconnect.restoredBannerMs | 2000 | 「已重连」条自动收起 | |
| ads.tableCenterWatermark | true | 牌桌中央水印（`*-table-center`） | `adSlotAllowed` + p0.css |
| ads.cardBack | true | 牌背广告（`*-card-back`） | 同上 |
| ads.settlementSlot | `off` | 结算页广告位（原右上角）——关闭 | `showDdzResultModal`、p0.css |
| ads.matchingSlot | `off` | 匹配页广告位——关闭 | |
| match.maxWaitMs | 3000 | 匹配最长等待 | |
| match.fillName | 茶馆小二 | 补位角色名 | |

## 解释与取舍（请 Ed 复核）

1. **还贡「只能还 10 以下」**：按「点数 ≤ 10」处理（2–10 含 10；J/Q/K/A 与大小王不可还）。配置 `gd.tributeReturnLimit`：`le10`（默认，≤10）/ `lt10`（严格小于 10，即 ≤9）/ `any`（不限，王仍不可还）。
   服务端目前**没有**进贡/还贡流程（`GdTable` 为 `skipTribute`，属 P1）；校验函数 `validateTributeReturn`（common）与 `validateReturnTribute`（gdLogic）及测试已就绪，P1 接入进贡时在收到还贡牌处调用即可。
2. **全不叫**：按 Ed 括号写法实现——全不叫 → 重发，最多重发 `maxRedeals`=2 次；第 3 副牌若仍无人叫，则第一个叫分的人当地主，底分 1。若想「连续两次全不叫就直接定地主」，把 `maxRedeals` 改成 1 即可。
3. **新手场上限**：`entryMax` 理解为「携带筹码上限」——不拦截进入，但服务端/客户端把携带封顶在 5000（输赢不超过携带，所以也不超过 5000）；卡片文案显示「携带 ≤ 5,000」。
4. **封顶**：普通场（初级/中级/高级/好友房）64×，新手场 32×；任何一方输赢不超过其携带筹码（既有「积分最小化 / carry clamp」逻辑，封顶标签会显示在结算明细里）。
5. **断线**：不再有任何「断线判负」。`forfeitAfterMs=0`；客户端自动重连窗口 = `holdSeatSeconds`。主动退出（用户点「退出」且已确认）仍视为主动离席并结算——这不是断线。
6. **广告**：只保留「牌桌中央水印」「牌背」。结算右上角、匹配页、轨道/皮肤/牌面/服装/房卡标签等位置全部关闭；水印 `pointer-events:none`，永不挡操作。槽位系统（`data-ad-slot` 元素、branding 投放配置）保持不变，只是放行名单收窄（`adSlotAllowed`）。
7. **麻将**：线上 推倒胡 规则未改；血流留 P1。
