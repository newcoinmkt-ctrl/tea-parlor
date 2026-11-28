# P0 规则配置（tea-rules）

所有 P0 中「待核实 / 待 Ed 拍板」的数值都集中在 `packages/common/src/tea-rules.js` 的 `TEA_RULES_DEFAULTS`。
默认值取自 `/workspace/chaguan-ui/p0/` 设计稿中的占位值；改值只需覆盖，不改代码。

- **服务端（权威）**：环境变量 `TEA_RULES_JSON`（深合并，未知键忽略），例如
  `TEA_RULES_JSON='{"ddz":{"allPassPolicy":"redeal","playSeconds":12}}'`
- **H5 预览（非权威，仅调试）**：`?rules=<urlencoded JSON>` 或 `localStorage.tp_rules_json`；运行时可在 `window.__teaRules` 查看。
- 护栏：秒数夹在 5–120；`match.maxWaitMs` 夹在 500–3000；`allPassPolicy` 非法值回落 `starter_landlord`。

| 键 | 默认 | 来源 / 说明 | 用于 |
|---|---|---|---|
| ddz.bidSeconds | 20 | doudizhu-bidding 闹钟 20 · V-20 | P0-04 |
| ddz.playSeconds | 15 | doudizhu-reconnect 闹钟 15 · V-20 | P0-04 |
| ddz.leadSeconds | 15 | 首出时长（同 playSeconds） | P0-04 |
| ddz.allPassPolicy | `starter_landlord` | 全不叫：首叫者 1 分当地主；或 `redeal`（重发）· V-01 | P0-01 |
| ddz.maxRedeals | 2 | `redeal` 时重发上限，超过即流局（不计输赢） | P0-01 |
| ddz.capMultiple | 0 | 封顶倍数，0 = 不封顶 · V-05 | P0-02 |
| ddz.trusteeOnTimeout | true | 超时后进入托管 | P0-04 |
| ddz.autoPlayLastCard | true | 剩最后一张且能出时自动出 | P0-04 |
| ddz.aiCarry | 0 | AI 携带上限（积分最小化），0 = 不限 | P0-02 |
| ddz.roomEntryMin | novice 1000 / classic 5000 / friend 1000 / normal 20000 / mid 100000 / high 400000 / top 2000000 | room-select 稿占位 · V-18 | P0-06 |
| gd.playSeconds | 15 | guandan-playing 闹钟 15 | P0-04/08 |
| gd.trusteeOnTimeout | true | | P0-04 |
| gd.doubleDownLevels | 3 | settlement-guandan「双下升 3 级」· V-17 | P0-07 |
| gd.singleDownLevels | 2 | 头游+三游 | P0-07 |
| gd.endDownLevels | 1 | 头游+末游 | P0-07 |
| gd.tributeReturnLimit | `le10` | 仅登记（进贡属 P1） | — |
| mj.playSeconds | 15 | P0 稿未给值 · 待核实 | P0-04 |
| mj.trusteeOnTimeout | true | | P0-04 |
| match.maxWaitMs | 3000 | matching「最长等待 3 秒」 | P0-06 |
| match.fillName | 茶馆小二 | 补位角色名 | P0-06 |
| reconnect.trusteeAfterMs | 30000 | 断线多久转托管 | P0-05 |
| reconnect.forfeitAfterMs | 60000 | 断线保留时长 | P0-05 |
| reconnect.restoredBannerMs | 2000 | 「已重连」条自动收起 | P0-05 |
| ads.settlementSlot | `top-right` | 结算页广告位 | P0-07/09 |
| ads.matchingSlot | `off` | 匹配页广告位（稿无） | P0-06 |
