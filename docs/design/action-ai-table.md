# T4：12 回合行动与赵军 AI

> 归属：B（规则/数值）｜审核门：G1｜波次：Wave 1
>
> 输入：[执行手册](../兵棋推演-执行手册.md) 第 1、2、4、6 节与 §12.5；[T0 MVP 范围](mvp-scope.md) §10；[T2 状态与胜负模型](state-model.md)（§1.1 接战口径、§2.1、§2.3、§5、§6、§9.4、§10、§13）；[T5 地图/单位](map-units.md) §1、§8.2、§11；[T3 12 回合 beat sheet](../content/turn-beat-sheet.md)（§1 十二回合、§5 裁决）；[T1 内容矩阵](../content/content-matrix.md)（§1.3、§2、§8）。
>
> 本文只把 T3 的 36 个选项落成**可实现的行动表、状态增减、可用条件与确定性赵军 AI**。不改剧情、不新增选项、不删风险；地图格与单位部署归 T5，纸面原型归 T6，数据契约落地归 C（T7）。本文不含 UI、坐标、HTML/JS、完整文案。
>
> 本轮为收口稿：S 的七条裁决已逐条落地（§8），新增字段全部进 §9 Schema addendum 并交 S 回填 T2/T5；未决项只剩 §7 三条。**G1 复审（T6 报回 R-1–R-8／R-13）的修复已落地，逐条台账与新测试值见 §12.1–§12.3；第二轮 T6 复审（N-1／N-2／N-3／R-14／R-3 文案）的修复见 §12.4–§12.6。**

## 0. 口径与不变量

1. **结算五步**（T2 §3.1）：展示 → 决策 → 行动结算 → 回合门 → 维护（`supply −2`，`supplyLineSecured` 时 −1）→ 检查 → `turnIndex +1`。第 6 回合门槛、`lineHeld`、`captured` 用**行动结算后、维护前**；`supply`／`morale` 硬失败用**维护后**。本文给出的“回合末值”＝维护后。
2. **无随机数**：赵军每一个反应都是 `(turnIndex, state, 本回合行动)` 的纯函数；同输入必得同输出。不存在“系统给假情报”（T1 §8 裁决 1）。
3. **赵军总攻锁定第 6 回合**：1–5 回合 `zhaoSortie` 恒为 `null`；第 6 回合门槛判定后冻结 `zhaoConfidence` 与 `zhaoSortie`（T2 §5.3 G1）。
4. **`zhaoConfidence` 只在第 1–6 回合变化**；第 7 回合起赵军行为由 `zhaoSortie`、`zhaoMain.engaged`、`zhaoMain.depth`、`zhaoCamp.captured` 驱动。
5. **`battleOutcome` 只在第 11 回合末或硬失败时写一次；第 12 回合只写 `reportAttribution` 与 `score`**（G0 裁决 1、T2 §13.2）。
6. **背水不进任何胜利条件**；`noRetreat` 只出现在 `zhaoConfidence +8`、第 6 回合门槛、士气损失 ×0.6 与“轻骑被歼 → 士气 −25”四处（T2 §1.2、§6.4）。
7. **“营备↑”的数值口径**：T3 的“营备↑”（R1-C、R2-B、R3-B）统一并入 `zhaoAlert +1`（每级门槛 −4）；**R1-C 佯攻与 R2-B 收买**产生 `zhaoAlert +1`（T2 §9.1 已明列），R3-B 的“营备整”只改变 `probe`，不叠加戒备。**第三轮（R-14）追加**：坚守分支 R9 的 `S-NIGHT-SAVE`／`S-NIGHT-TRAP` 也各写 `备 +1`（见 §1.5）；该时点 `zhaoAlert` 已随第 6 回合门槛冻结，只作复盘/叙事，不回写 `gateScore`。理由：T2 只给了 `zhaoAlert` 一个进入门槛公式的量，另设“营备”字段会与 §5.1 冲突。
8. **`zhaoMain.depth`（0–2）是 R7–R9 的唯一窗口尺度**（T2 §2.3 规则 9、§13.8）。本文用它替代候选方案里的 `window` 软字段：R6 佯退 `+1`、R7 有序后撤 `+1`／死守 `+0`／反冲锋 `−1`、R8 等全部离营 `+1`；每次写入都 `clamp(0,2)`。第 8 回合“早出是否安全”与第 9 回合“能否回救”都由它判定。**主线落点（G1 复审 R-1）**：`深=2` 且 R9 夺营判定成功时，轻骑损失再减 1 档（下限 0）——`guard=1` 可 0 损失、`guard=2` 只扣 1 档；这是“引得更远、回援不及”的收益，**`depth` 不进 `battleOutcome` 的任何条件行**（只经轻骑档位影响代价线）。
9. **夺营前提**（T2 §2.3 规则 10、§13.9）：`captured=true` 只允许在 `zhaoMain.engaged=true`（空营）或 `zhaoMain.routed/escaped=true`（强攻得手）时写入；赵主仍在 `camp` 且未溃 → 夺营判定**直接失败**，不进攻营代价结算。R9 的 `A9-*` 走 **`engaged=true` 这一支**即满足前提，**不把赵主提前伪造成 `routed`／`escaped`**；只有强攻（`A10-STORM`／`S-STORM`）才先迫使赵军出营、再写 `routed`（§8 第 6 条）。
10. **接战士气只计一次（S 裁决 1、T2 §1.1／§2.3 规则 11）**：`气 −6` 只出现在两处——第 7 回合赵军总攻（`lineHeld=false` 时 ×2，即 −12）与第 11 回合 `A11-PINCER` 的汉军主动压上（−6）。**`A7-CHARGE` 的 −10 已含第 7 回合总攻 −6（含其翻倍口径）**，AI 表不得再给该行动追加一次总攻 −6；R8–R10（等待、夺营、换旗、攻心）**一律不再扣接战 −6**，R9 的 `气 +12/+8/+6` 是攻心收益，不与接战费抵扣。**另（R-3）**：选择 `A7-CHARGE` 即**无条件** `lineHeld=false`（放弃“以正合”），不再按“结算后 `气 ≤30`”判。
11. **记法**：`粮`＝`supply`，`气`＝`morale`，`轻`＝`hanCavalry.strength`，`主`＝`hanMain.strength`，`轻敌`＝`zhaoConfidence`，`备`＝`zhaoAlert`，`深`＝`zhaoMain.depth`。`〔R#-X〕`表示对应 T3 该回合的选项。区域用 T5 id：`approach/pass/bank/hills/camp`，界面显示“半背水阵”、字段仍为 `半背水`。
12. **zone 写入口径（与 T5 §8.2、§8.5 对齐）**：`hanMain` 在 R3 写 `pass`、R4 写 `bank`；`hanCavalry` 只在 R9 夺营执行时写 `hills→camp`（R8 只写 `committed`，不动 zone；R6 早出不动 zone，以免与 T5 §8.5 不变量 3“`zone==='camp'` ⇒ `committed`”冲突）；`zhaoMain` 在 R6 按 `zhaoSortie` 写 `camp→bank`；**R11 的 `A11-PINCER`／`A11-PURSUE`／`A11-GAP` 都不改任何 zone**，只用箭头表达（T5 §11 裁决 5）。
13. **所有“窗口”判断只用 `depth` 与 `lineHeld`**，不引入第二套软字段；`probe` 是派生量（§2.1），不入存档，**取值时点固定为“回合开始值”**（本回合行动结算前的状态；R-13）。

## 1. 十二回合行动表

> 读法：每行一个行动。“立即状态变化”是**行动结算**写入的值（未含维护 −2；坚守分支的维护口径见 §1.5）；回合末值校验见 §5。日志 `reasonKey` 供复盘检索与单测断言（T2 §10 约束 3）。表中“基础值”指未计 `columnMoving` 折扣的数值。

### 1.1 第 1–4 回合（算）

| 行动 ID／名称 | 可用条件 | 立即状态变化 | 赵军响应 | 失败／边界 | reasonKey | T3 |
|---|---|---|---|---|---|---|
| `A1-MARCH` 立即进军 | 恒真 | `粮 −3`；置 `columnMoving=true`（R3 三个选项的 `supply` 折扣口径见 §4.2） | 前哨报“汉军已动”；`probe` 按 §2.1 公式，`备` 不变 | 无情报：第 6 回合只能读“赵军出营”，读不到“为何出营”（无 `reject` tag）；上限惨胜（T2 反例 1） | `ACT_MARCH`、`MOD_COLUMN_MOVING` | R1-A |
| `A1-SCOUT` 先派斥候 | 恒真 | `粮 −4`；`intel` 来源 `scout`（0→1） | 远观未被察觉，`备` 不变 | 只知“垒高守严”，不产生 `reject` tag；若 R2 仍不查，`intel` 停在 1 | `ACT_SCOUT`、`INTEL_SOURCE_SCOUT` | R1-B |
| `A1-FEINT` 佯攻试探 | 恒真 | `粮 −5`、`气 −2`、`轻敌 +5`、`备 +1`（上限 2） | 出小股接战即收，回报“汉军轻进”；`probeOf` 本回合被覆盖为 0（不额外抬升试探档），但 `轻敌 +5` 可能抬升下回合档位 | 提前暴露：第 6 回合门槛 −4；若 R5 再挑衅则 `备=2` → 门槛共 −8 | `ACT_FEINT`、`ZHAO_ALERT_UP` | R1-C |
| `A2-INTERCEPT` 截获军令 | 恒真 | `粮 −3`；来源 `intercept`；`intel=min(2,来源数)`；**行动前 `intel≥1` → tags `reject`+`route`；`intel=0` → 仅 `route`** | 间者暴露（无后续来源可用），`备` 不变 | `intel=0` 时缺“拒谏”层：门槛数值不变，但第 6 回合无解释、复盘判“不知彼”（T3 R1 失败/边界） | `ACT_INTERCEPT`、`INTEL_TAG_REJECT`／`INTEL_TAG_ROUTE_ONLY` | R2-A |
| `A2-BRIBE` 收买吏卒 | 恒真 | `粮 −7`；来源 `bribe`；tags `reject`+`camp`；`备 +1`（上限 2） | 赵营小清查、营门加岗 → `备 +1`；`probe` 不变 | 比截获贵 4 粮且多 −4 门槛；唯一优势是“未侦察也能直接拿到拒谏结论” | `ACT_BRIBE`、`ZHAO_ALERT_UP` | R2-B |
| `A2-NOSCOUT` 不查 | 恒真 | 无变化（`intel` 不变） | 无响应 | 情报停 0/1；门槛不足 → 坚守分支（T2 §5.4）；上限惨胜 | `ACT_NO_INTEL` | R2-C |
| `A3-RUSH` 轻装急进 | 恒真 | `粮` 基础 −6；`columnMoving=true` 时 −4；`气 −4`、`轻敌 +3`；置 `arriveEarly=true`；`hanMain.zone→pass` | 天亮才见汉军已在道内且“未见大将旗鼓” → `probeOf` 覆盖为 0 | 辎重掉队：`lineHeld=false` 时更易触 `气 ≤15`；省粮不省疲劳（`columnMoving` 不减士气） | `ACT_RUSH`、`MOD_ARRIVE_EARLY` | R3-A |
| `A3-STEADY` 稳步推进 | 恒真 | `粮` 基础 −2；`columnMoving=true` 时折扣 2 → **实付 0**（下限 0）；`气 0`、`轻敌 −2`；`arriveEarly=false`；`hanMain.zone→pass` | 已列阵、营备整 → `probeOf` 覆盖为 0（不叠加 `备`） | 天亮才到：无 `arriveEarly` → 条件准备分 −4；第 4 回合阵位变差（T5 落位） | `ACT_STEADY` | R3-B |
| `A3-SPLIT` 分兵护粮 | 恒真 | `粮` 基础 −4；`columnMoving=true` 时 −2；`气 −2`；`supplyLineSecured=true`；`主 −1`、`轻 −1`；`hanMain.zone→pass` | 无察觉 | 轻 2 档 → `guard≥2` 时攻营即被歼；主 2 档 → `lineHeld=false` 后更快崩 | `ACT_SPLIT`、`MOD_SUPPLY_LINE` | R3-C |
| `A4-BACKWATER` 背水列阵 | 恒真 | `粮 0`、`气 0`、`轻敌 +8`；`formation='背水'`、`noRetreat=true`；`hanMain.zone→bank` | 垒上鼓噪指点（史实“大笑”）；`probe` 按 §2.1 公式 | 无退路：R7 后撤踩踏（`气 ≤20` 时 `主 −1`）；轻骑被歼 → `气 −25`（T2 §1.2） | `ACT_FORM_BACKWATER`、`MOD_NO_RETREAT` | R4-A |
| `A4-TERRAIN` 据险列阵 | 恒真 | `粮 0`、`气 0`、`轻敌 −8`；`formation='据险'`、`noRetreat=false`；`hanMain.zone→bank` | 只以弓弩相持，不出；`probeOf` 覆盖为 0 | 第 6 回合门槛 −8（轻敌）−6（据险公式项）；R7 后撤有路 → `主 −1`（市人真跑） | `ACT_FORM_TERRAIN` | R4-B |
| `A4-HALF` 半背水阵 | 恒真 | `粮 −1`、`气 −1`、`轻敌 +2`；`formation='半背水'`、`noRetreat=false`；`hanMain.zone→bank` | 记下“汉军有后队”；`probe` 随公式变化 | `lineHeld` 只在 `intel==2` 时成立（T2 §2.3 规则 5）→ 无确认情报即固定不住正兵 | `ACT_FORM_HALF` | R4-C |

### 1.2 第 5–8 回合（势）

| 行动 ID／名称 | 可用条件 | 立即状态变化 | 赵军响应 | 失败／边界 | reasonKey | T3 |
|---|---|---|---|---|---|---|
| `A5-WEAKNESS` 继续示弱 | `formation≠null` | `粮 0`、`气 −5`、`轻敌 +12`（`intel==2` → **+17**）；`hanShowedWeakness=true` | `probe` 随 `轻敌` 升档（上限 2） | 演过头：**回合开始** `probe≥2` → 额外 `气 −4`（真接触，§2.1）；本回合才涨到 68 不回溯计算（R-13） | `ACT_SHOW_WEAKNESS`、`ZHAO_PROBE_CONTACT` | R5-A |
| `A5-PROVOKE` 派小队挑衅 | `备 < 2` | `粮 −2`、`气 −2`、`轻敌 +9`、`备 +1` | 回击小队；日志输出 `probeTier`（测出兵速度） | `备=2` 时不可用（只剩 2 个行动）；挑衅与戒备同价，可能净损门槛 | `ACT_PROVOKE` | R5-B |
| `A5-HIDEBANNER` 藏起旗鼓 | 恒真 | `粮 0`、`气 −3`、`轻敌 +6`；`hanHiddenBanner=true`（门槛再 +4） | 回报“汉军兵少且无大将旗” | 指挥信号差：R7 后撤额外 `气 −2` | `ACT_HIDE_BANNER` | R5-C |
| `A6-STORM` 立即夺营（早出） | `轻 intact` 且 `轻≥1`（**第 6 回合起即可提前投入**） | `粮 −3`；**按 §0 规则 9 直接失败**（`engaged=false`）：`captured=false`、`retaken=true`、`轻 −2`（3→1）；**不置 `committed`**（保住 R8 再抢跑的机会，也正是 T3 R8“两次提前必被夹”的路径）；不改 `hanCavalry.zone`（T5 §8.5 不变量） | 赵军分兵回救，转身夹击 | 轻 `3→1`，R9 任何夺营都会被歼（`guard≥1` 再扣 1）→ `failureLocked='cavalry'`；**T8 必须在此选项写明确警告：“早出必被回救、轻骑重创”**（S 裁决 4） | `ACT_STORM_EARLY`、`ZHAO_RETURN`、`CAVALRY_DESTROYED` | R6-A |
| `A6-WAIT` 再等一等 | 恒真 | `粮 −3`、`气 0`；`深` 不变 | 继续逐利离营；`guard` 用 R6 门槛档位 | 正面多撑一段（代价在 R7 总攻）；`lineHeld=false` 时空营开着没人夺 | `ACT_WAIT_WINDOW` | R6-B |
| `A6-FEIGN` 佯退诱敌 | `formation≠null` 且 `气 ≥30` | `粮 −3`、`气 −6`；`深 +1`；`zhaoMain.zone→bank` | 争鼓旗而前，追得更远 | 结算后 `气 ≤25` → 立即 `lineHeld=false`；`深` 只改善窗口，不改善 `lineHeld` 与赵军减员。**边界**：`zhaoSortie='none'`（坚守分支）时无追兵 → **不写 `深`、不改 `zhaoMain.zone`**，代价照付，日志 `ZHAO_NO_CHASE` | `ACT_FEIGN_DEEP`、`ZHAO_DEEP_CHASE` | R6-C |
| `A7-WITHDRAW` 有序后撤（佯败） | 恒真（`noRetreat` 也可：退向水岸不是逃跑） | `气 −8`（背水 ×0.6 → **−5**）；`深 +1`；`zhaoMain.zone→bank`；若 `noRetreat` 且结算后 `气 ≤20` → `lineHeld=false` 且 `主 −1`；若 `formation='据险'` → `主 −1` | 空壁争汉鼓旗（史实），逐利而前 | 秩序一崩即真败；`lineHeld=false` → 赵军不减员（T2 §2.3 规则 5） | `ACT_WITHDRAW_FEIGN`、`LINE_HELD_TRUE`／`LINE_HELD_FALSE` | R7-A |
| `A7-HOLD` 死守河岸 | 恒真 | `气 −4`；`深 +0`；`zhaoMain.zone→bank`（不出壁前） | 停在近处，回援距离短 | 窗口最差（`深=0`）：R8 早出必被回援；`lineHeld` 照常判 | `ACT_HOLD_LINE` | R7-B |
| `A7-CHARGE` 反冲锋 | `气 ≥30` 且 R6 未选 `A6-FEIGN` | `气 −10`（**已含第 7 回合总攻 −6，含其翻倍口径；AI 不得再追加第二次 −6**）；赵军 `strength −1`；`深 −1`（下限 0）；`zhaoMain.zone→bank`；**无条件 `lineHeld=false`**（放弃“以正合”，R-3） | 稍退复整，回援距离缩短 | 一挫即溃；放弃诱敌 → `深` 更低、`lineHeld=false` → 赵军 7–9 回合不减员且汉主 `主 −1`，R8/R9 窗口更差 | `ACT_COUNTERCHARGE` | R7-C |
| `A8-COMMIT-NOW` 现在出击 | `轻 intact` 且 `轻≥1` 且 `!committed` | `粮 −2`；`committed=true`；**不改 `hanCavalry.zone`（入营在 R9 执行时写，T5 §8.2）**；`深 ≥1` → 无额外损失；`深=0` → 回援太快，`轻 −2`、`CAVALRY_EARLY_LOSS` | 早出：回援部队转身夹击 | `深=0` 时 `轻 −2`，R9 通常被歼 → `failureLocked='cavalry'`；`深=1` 时早出即安全，但 R9 吃不到 `深=2` 的减损（§4.3、§6） | `ACT_CAV_COMMIT_NOW` | R8-A |
| `A8-WAIT-ALL` 等赵军全部离营 | `轻 intact` 且 `轻≥1` 且 `!committed` | `粮 −3`；`committed=true`；不改 `hanCavalry.zone`；`深 +1`（赵军继续逐利，clamp 2）；轻骑无额外损失（等待费已在 R6-B 预付，见 §4.2） | 继续逐利，营中只剩守军 | `lineHeld=false` 且 `深 ≤1` → R9 夺营被回救；**`深=2` 时 R9 夺营少扣 1 档轻骑**（R-1：`深=1` 用 1 粮换 1 档轻骑，`深` 已为 2 时这 1 粮买不到东西，见 §6） | `ACT_CAV_WAIT` | R8-B |
| `A8-BURN` 分兵烧粮 | `轻 ≥2` | `粮 +6`、`轻 −1`；`committed=true`；`splitRaid=true`、`zhaoTurnedEarly=true`；`zhaoCamp.guard −1`（下限 1，火损）；`深` 不变；不改 `hanCavalry.zone` | 后队开始回望，回援提前 | R9 得粮由 `+8` 降为 `+2`（营中粮被烧）；`zhaoTurnedEarly` 使 R10 全换旗/喊话不可用、R9 成功后追加 `气 −4`；主线净负，仅坚守分支有价值（§4.3） | `ACT_BURN_SUPPLY`、`MOD_SPLIT_RAID` | R8-C |

### 1.3 第 9–11 回合（界）

> R9 三个夺营行动的公共口径：执行时写 `hanCavalry.zone→camp`（若本回合判 `retaken`，退回 `hills`，与 T5 §8.2 的“早出被回救退回”同构）；`flagCap` 由“只能惨胜”的夺营方式写 `partial`。R9 的攻营扣减若使 `轻≤0` → `status='destroyed'` 且 `captured=false`（§3 规则 3b，R-7）。
>
> **R11 的进入前提（R-4）**：只有 `captured=true` 才进入第 11 回合。`captured=false` 的路径在第 10 回合末已锁 `failureLocked='camp'` 并写好 `battleOutcome=defeat`，**不进入 R11**（也就不会出现“无合法行动”）。进入 R11 后：`lineHeld=true` → 夹击／留缺口／追击三项；`lineHeld=false`（含反冲锋、坚守分支）→ 只有留缺口／追击两项。

| 行动 ID／名称 | 可用条件 | 立即状态变化 | 赵军响应 | 失败／边界 | reasonKey | T3 |
|---|---|---|---|---|---|---|
| `A9-FLAGTOWER` 直取旗台 | `committed` 且 `轻≥1` 且 `!captured` 且 `engaged` | `粮 −3`；判定顺序见 §3 规则 3：先 §0 规则 9（不满足即直接失败），再 `guard=3` 且 `轻<3` → `captured=false`（`轻 −1`），否则按 `guard` 扣 `轻` 并成功（**`深=2` 且成功 → 本次扣减再 −1 档，下限 0**，R-1）→ `粮 +8`（`splitRaid` → +2；`granaryBurned` → 0）、`气 +12`、赵军 `strength −1`、`captured=true`、`cutOff=true`；若 `!lineHeld` 且 `深 ≤1` → `retaken=true`、`captured=false`、`轻 −2`；`zhaoTurnedEarly` → 成功后追加 `气 −4` | 回援队列转身；夺营成功 → 后队回望 | 攻不下或回救 → R10 无旗可换 → 第 10 回合末 `camp` 锁 | `ACT_TAKE_FLAGTOWER`、`CAMP_CAPTURED`／`CAMP_RETAKEN` | R9-A |
| `A9-GATE` 攻击营门 | `committed` 且 `轻≥1` 且 `!captured` 且 `engaged` | `粮 −3`、`气 +8`；`captured=true`；`轻 −1`（`guard=2` 时 −2、`guard=3` 时 −2 且要求 `轻=3`；**`深=2` 且成功 → 再 −1 档，下限 0**，R-1）；`flagCap='partial'`；`粮 +8`（`splitRaid` → +2；`granaryBurned` → 0）；回救判定同 `A9-FLAGTOWER` | 守军据营门；回援先到 | 旗台未下 → 换旗上限 `partial` → `escaped=true` → 惨胜上限 | `ACT_TAKE_GATE`、`MOD_FLAG_CAP` | R9-B |
| `A9-FIRE` 放火制造混乱 | `committed` 且 `轻≥1` 且 `!captured` 且 `engaged` | `粮 −3`、`气 +6`；`guard −1`（下限 1，守军自散）；**`轻` 无额外损失（不按 `guard` 扣减、也不会归零）**；`captured=true`；`flagCap='partial'`；**得粮 `+0`**（`granaryBurned=true`）；`zhaoTurnedEarly=true` → 同回合追加 `气 −4`（净 `气 +2`），R10 全换旗/喊话不可用 | 见火知营中有变，回援更快 | 得粮 0 ＋ 换旗封顶 ＋ 士气净收益最低 → 只能惨胜；回救判定同 `A9-FLAGTOWER` | `ACT_FIRE_CAMP`、`MOD_BURNED_GRANARY` | R9-C |
| `A10-FLAG-ALL` 全部换旗 | `captured` 且 `flagCap≠'partial'` 且 `!zhaoTurnedEarly`（**情报不再是前置**，N-1） | `粮 −1`、`气 +10`；`flag='full'` | 「壁皆汉赤帜，而大惊」（史实） | `intel=0/1` 时**可用**：夺营成功本身已提供换旗所需的营内信息，而 `intel<2` 仍由 `escaped` 公式封顶为惨胜，不会让无情报线拿历史性胜利；`flagCap='partial'` 或 `zhaoTurnedEarly` 时不可用；被打断 → `flag` 降 `partial` | `ACT_FLAG_ALL` | R10-A |
| `A10-FLAG-PART` 只换一部分 | `captured` | `粮 −1`、`气 +5`；`flag='partial'` | 部分队列仍战 → `escaped=true` | 封顶惨胜；`flagCap='partial'` 或 `zhaoTurnedEarly` 时是唯一可选换旗 | `ACT_FLAG_PART` | R10-B |
| `A10-CALL` 喊话劝降 | `captured` 且 `intel==2` 且 `!zhaoTurnedEarly` | `粮 0`、`气 +7`；`flag='partial'`；赵军 `strength −1`（一部不战而退） | 将校弹压、重新列阵 | `zhaoTurnedEarly` 时不可用；可用的场合若被打断：`气 +0` 且 `flag` 不变（→ 失败）；一开口即暴露“人少” | `ACT_CALL_SURRENDER` | R10-C |
| `A11-PINCER` 前后夹击 | `captured` 且 `lineHeld` 且 `主 ≥2` 且 `轻 ≥1` | `粮 −3`、`气 −6`（本回合唯一一次接战 −6）；赵军 `strength −1`；**不改任何 zone**（`hanMain` 留 `bank`、`hanCavalry` 留 `camp`），只用“前压”“下壁”两条箭头表达（T5 §11 裁决 5） | 溃散 | `lineHeld=false` 或 `主<2` → 不可用；赵军 `strength ≥4` → 对撞（`主 −1`、额外 `气 −6`、`routed=false` → 失败） | `ACT_PINCER`、`BATTLE_OUTCOME` | R11-A |
| `A11-GAP` 留缺口 | `captured` | `粮 −2`、`气 −2`；`escaped=true`；不改 zone | 有序退走 | 放走主力 → 惨胜；`routed` 仍需 `flag≠none` 且 `strength ≤3` | `ACT_LEAVE_GAP` | R11-B |
| `A11-PURSUE` 追击到底 | `气 ≥30` | `粮 −5`、`气 −12`；赵军 `strength −2`；追击前 `strength ≥3` → 穷寇死战 `routed=false`；**不改 `hanCavalry.zone`（留 `camp`），只出追击箭头**（T5 §11 裁决 5 同口径：R11 不改 zone） | 先溃后死斗 | `strength ≥3` 必失败；「赢这一仗，输下一仗的本钱」；数值待 T6 复核（§6） | `ACT_PURSUE`、`ZHAO_LAST_STAND` | R11-C |

### 1.4 第 12 回合（归因）

| 行动 ID／名称 | 可用条件 | 状态变化 | 赵军响应 | 失败／边界 | reasonKey | T3 |
|---|---|---|---|---|---|---|
| `A12-BACKWATER` 归因“背水之勇” | `battleOutcome≠null` | 仅 `reportAttribution='backwater'`；断言：其余字段不变 | 无（战事已止） | 日志无 `noRetreat` → 判“你的选择不支持这个结论”，归因分 4（T2 §8.1） | `ACT_ATTR_BACKWATER`、`ATTR_CONTRADICTION` | R12-A |
| `A12-CAVALRY` 归因“奇兵之巧” | 同上 | `reportAttribution='cavalry'`；其余字段不变 | 无 | 轻 `strength<2` → 归因分 12（T2 §8.1） | `ACT_ATTR_CAVALRY` | R12-B |
| `A12-FORESIGHT` 归因“先知与条件” | 同上 | `reportAttribution='foresight'`；其余字段不变 | 无 | 四条件不齐 → 归因分 10；不齐且硬失败 → 败因归因（三卡同构） | `ACT_ATTR_FORESIGHT` | R12-C |

**第 12 回合硬断言**：写入前后 `supply/morale/intel/zhaoConfidence/hanMain/hanCavalry/zhaoMain/zhaoCamp/battleOutcome/failureLocked` 全部相等；单测对这 12 个字段逐个断言（T2 §10 约束 2）。

### 1.5 坚守分支替代行（`sortie='none'`）

进入条件：第 6 回合 `gateScore<55` → `zhaoSortie='none'`、`siegeBranch=true`、`guard=3`。R7–R10 无接战（R9 的夜袭只是粮道事件，不判接战、不扣接战 −6；R11 是否进入见下），每回合按 T2 §4 替代行结算：`粮 −5`＝维护 −2 ＋ 断粮道 −3；`supplyLineSecured=true` 时改为 `粮 −1`（维护 −1，且免疫断粮道，T2 §1.1）；`气 −2`；`粮<20`（缺粮）后自下一回合起追加 `气 −3`。**`气 −2` 只属于 `S-HOLD` 与它的替代 `S-NIGHT-IGNORE`（两者同数）：`S-BURN`／`S-STORM`／`S-NIGHT-SAVE`／`S-NIGHT-TRAP` 是“替换 `S-HOLD`”，本回合不再另扣 `气 −2`（R-6）**——TV5 因此只有一套 `气` 数。该分支常态为 `zhaoMain.engaged=false`、`深=0`（仅 `S-STORM`／`A10-STORM` 在 R10 内临时置 `engaged=true`），**R7–R9 不提供任何夺营行动**（§0 规则 9：赵主仍在 `camp` 且未溃，夺营直接失败）。**R9 不再是纯倒计时（R-14）**：该回合以唯一事件“赵军夜袭粮道”替换 `S-HOLD`，提供三个行动（见下表）；三行的 `粮` 均为**含维护**的当回合合计，引擎不再追加一次维护。

| 行动 ID／名称 | 可用条件 | 立即状态变化 | 赵军响应 | 失败／边界 | reasonKey |
|---|---|---|---|---|---|
| `S-HOLD` 对峙待变（R7、R8、R10） | 恒真 | 见上（`粮 −5`／`气 −2`） | 坚守不出，袭扰粮道 | 拖到粮尽或第 10 回合死线；**R9 不用此行**，改走夜袭三选一 | `ACT_SIEGE_HOLD` |
| `S-BURN` 分兵烧粮（仅 R8） | `轻 ≥2` | `粮 +6`、`轻 −1`、`guard 3→2`、`splitRaid=true`；**不置 `zhaoTurnedEarly`**（赵军未出营、无回援队列，见 §4.3）；**不另扣 `气 −2`**（R-6）；本回合维护仍按 −5 → 净 `粮 +1` | 营中救火 | 唯一能降低守备、打开强攻窗口的手段（R9 的 `S-NIGHT-TRAP` 是第二出口，见 §4.3） | `ACT_BURN_SUPPLY` |
| `S-STORM` 强攻营垒（仅 R10） | `主 ≥2` | `粮 −3`、`气 −6`、`主 −1`（**不再另扣 `气 −2`**，R-6）；**先置 `zhaoMain.engaged=true`（迫使赵军出营迎击），再判夺营**（满足 §0 规则 9，不预先伪造 `routed`）；`guard≤2` → `captured=true`、`flag='partial'`、`flagCap='partial'`、`routed=true`、赵军 `strength=min(3,·)`、`粮 +2`、`气 +4`；`guard=3` → 直接失败，`captured=false`（`主 −1`、`气 −6` 照付） | 出营迎击夺营分队，营垒失守后无营可归 | 成功仅得惨胜（`sortie≠full` → 四条件缺“诱敌”）；失败 → 第 10 回合末 `camp` 锁 | `ACT_SIEGE_STORM`、`SIEGE_OUTCOME` |

**R9 唯一事件：赵军夜袭粮道（仅坚守分支，R-14）**

> 三行替换 `S-HOLD` 的当回合结算，`粮` 为**含维护的合计**；`supplyLineSecured=true` 时三行 `粮` 统一按维护 −1 计（免疫断粮道），差异只剩 `气`／`备`／`guard`。`备 +1` 按 T2 的 0–2 上限钳制（`备=2` 时不再增长）。三行都付真实代价，`guard` 只能通过 `S-NIGHT-TRAP` 获得、且下限 1，不存在“白拿 guard”的选项（`guard=1` 时 TRAP 的减守被下限吃掉，属文案必须警告的陷阱）。

| 行动 ID／名称 | 可用条件 | 立即状态变化（含维护） | 赵军响应 | 失败／边界 | reasonKey |
|---|---|---|---|---|---|
| `S-NIGHT-SAVE` 回救粮道 | 恒真 | `粮 −2`（回救成功，断粮道 0 ＋维护 −2）、`气 −3`（夜间来回、队形散）、`备 +1`（赵军看到汉军分兵救粮） | 夜袭队见援兵即退，改日再来 | 粮食保住但士气与警戒受损；`备` 在第 6 回合门槛后已冻结，只作复盘/叙事 | `ACT_SIEGE_NIGHT_SAVE`、`ZHAO_NIGHT_RAID` |
| `S-NIGHT-IGNORE` 不理 | 恒真 | `粮 −5`（断粮道 −3 ＋维护 −2）、`气 −2`——**与旧 `S-HOLD` 同数** | 粮道被抢，赵军士气稍振 | 干耗：本回合没有任何新信息，只剩倒计时 | `ACT_SIEGE_NIGHT_IGNORE`、`ZHAO_NIGHT_RAID` |
| `S-NIGHT-TRAP` 将计就计 | 恒真 | `粮 −3`（被抢走一部 −1 ＋维护 −2）、`气 −4`（夜间设伏、又被识破一半）、`zhaoCamp.guard −1`（下限 1）、`备 +1` | 夜袭队中伏，营中再抽人下山接应 → 守备更薄 | `guard=1` 时 `guard −1` 被下限吃掉（白付 `粮 −3／气 −4`）；`guard=2` 时减守不改变 `S-STORM` 的 `guard≤2` 门槛，也是白付——**只在 `guard=3` 时才是出路** | `ACT_SIEGE_NIGHT_TRAP`、`ZHAO_NIGHT_RAID` |

> **夜袭的结算口径（R-14）**：① 三行都**不置** `zhaoMain.engaged`、**不改** `depth`／`zone`、**不判**接战；② **实现拆分**（避免与五步流程的维护步重复扣）：非 `supplyLineSecured` 时可拆成“行动结算 `粮 0／−3／−1`”＋“维护 `−2`”，`supplyLineSecured=true` 时行动结算三行均为 0、维护 `−1`，合计即上表；③ `粮<20` 的缺粮链仍按 T2 从下一回合起算；④ `S-NIGHT-SAVE`／`S-NIGHT-TRAP` 的 `备 +1` 不回写已冻结的 `gateScore`（T2 §1.2），它的意义在复盘与之后 T17 的观感观察；⑤ 三行都不改 `splitRaid`／`granaryBurned`／`zhaoTurnedEarly`（同理，`S-NIGHT-TRAP` 的 `guard −1` 是事件结算，不是 `A8-BURN` 的 `splitRaid`）。

> **R10 补充行（主分支 `!captured` 时）**：第 10 回合仍可强攻一次（T2 §4 R10 进入条件“captured 或仍可强攻一次”）。行动 `A10-STORM`＝用主力强攻旗台：`粮 −3`、`气 −6`、`主 −1`；`zhaoMain.engaged` 已为 `true`（R7 起），故满足 §0 规则 9；成功需 `guard ≤2` 且 `主 ≥2` → `captured=true`、`flag='partial'`、`flagCap='partial'`（仓促换旗）、**`routed=true`、赵军 `strength=min(3,·)`**（与 `S-STORM` 同口径，N-2）、`粮 +2`、`气 +4`；失败 → `captured=false`。**因此强攻成功必进 R11 且 `routed` 必为真，不存在“强攻成功但仍 O3 `defeat`”**；但它最好也只是惨胜（`sortie≠'full'` 已使四条件缺“诱敌”）。主分支 `!captured` 时 `A10-FLAG-*` 三项全部不可用，本回合只剩 `A10-STORM` 一个行动，属**失败收束**，不补水回合（T3 §5 裁决 2；口径见下 N-3）。
>
> **第 10 回合末的分岔（R-4，写死）**：维护后 `turnIndex=11 > 10`。若 `captured=false`（含 `S-STORM` 失败、主分支无强攻成功）→ `failureLocked='camp'`、`battleOutcome=defeat`，**不进入 R11**，直接转第 12 回合败因归因；若 `captured=true`（`S-STORM`／`A10-STORM` 成功）→ 进入 R11。
>
> **坚守分支的 R11（`captured=true` 时才存在）**：该分支 `lineHeld=false`（R7 未接战、不判固定），故 `A11-PINCER` 不可用，R11 只有 `A11-GAP` 与 `A11-PURSUE` 两项（`A11-GAP` 的 `captured` 条件此时成立）——这是失败分支的正常收束，不是缺选项；`captured=false` 时 R11 根本不存在，因此**不存在“0 个合法行动”的软锁**。
>
> **覆盖自检（12 回合 × 3 ＝ 36 个主行动，无水回合）**：R1–R12 主分支各 3 个行动；`A10-STORM` 与六个 `S-*` 行（`S-HOLD`、`S-BURN`、`S-STORM`、`S-NIGHT-SAVE`、`S-NIGHT-IGNORE`、`S-NIGHT-TRAP`）是失败/坚守分支的替代行，不计入 36。**坚守分支 R9 不再只有 `S-HOLD`**：夜袭事件给出 3 个可用行动（R-14），该回合从“纯倒计时”恢复为真实取舍。主分支的可用条件会在**六处**把某回合压到 2 个：`A5-PROVOKE`（`备=2`）、`A6-STORM`（`轻<1`）、`A8-BURN`（`轻<2`）、`A10-FLAG-ALL`（`flagCap='partial'` 或 `zhaoTurnedEarly`）、`A10-CALL`（`intel<2` 或 `zhaoTurnedEarly`）、`A11-PINCER`（`lineHeld=false` 或 `主<2` 或 `轻<1`）。其中 `A10-FLAG-ALL` 的失效条件**不再含 `intel<1`（N-1）**，因此 **TV2 的 R10 恢复为 `A10-FLAG-ALL`＋`A10-FLAG-PART` 两个可用行动**，“每回合 2–3 个行动”在必跑向量上重新成立。
>
> **收束回合行动数例外（N-3）**：失败/坚守收束回合**允许 1–2 个行动**，且不计入 36 个主行动——① `!captured` 的主分支 R10 只剩 `A10-STORM`（1 个）；② 坚守分支 R10 有 `S-HOLD` + `S-STORM` 两个（`S-HOLD` 仍可拖一日）。这两处是收束，不补水回合、不新增行动、不改数值。③ **残留组合**：`captured=true` 且（`flagCap='partial'` 或 `zhaoTurnedEarly`）且 `intel<1` 时，R10 仍只剩 `A10-FLAG-PART` 一个行动（“夺营方式已封顶＋无情报”双重代价叠加）。S 本轮只裁决放宽 `A10-FLAG-ALL`，故保留并在 §12.4 列为 T6 观察项；若仍有争议，需 S 另裁，本轮不新增行动。
>
> 任何回合都不存在“只播一段、无需决策”的空行动：每个行动至少改一项状态或一条 AI 分支；坚守 R9 的三行分别改 `粮/气`、`guard` 与 `备`，且三行都付真实代价。

## 2. 赵军 AI 表

### 2.1 AI 不变量

- 单入口 `resolveZhaoAI(state, action)`，纯函数，返回 `{state', log[]}`，日志每条含 `turnIndex`、`reasonKey`、旧值、新值。
- 无 `Math.random`、无时间依赖、无外部输入；同状态同行动必得同结果（可单测“跑两遍结果逐字段相等”）。
- 赵军只有五个决策量：`zhaoSortie`（第 6 回合定）、`probe`（1–5 回合派生）、`depth`（6–8 回合按后撤方式写）、`guard`（第 6 回合定，火损可减）、`engaged/routed/escaped`（7–11 回合判定）。
- `probe` 是**派生量**，不写入存档、不设默认值：`probeOf(stateStart, action)` 为纯函数，**`stateStart` 固定取“回合开始值”**（本回合 `zhaoConfidence`／`zhaoAlert` 的任何增减生效之前；R-13）。
  - `tier(x)`：`x<50 → 0`；`50–64 → 1`；`≥65 → 2`。
  - `probeOf = 0`，当本回合行动 ∈ {`A1-FEINT`、`A3-RUSH`、`A3-STEADY`、`A4-TERRAIN`}（赵军本回合不收这条线的试探情报，见 §2.2）。
  - 其余情况 `probeOf = clamp(tier(zhaoConfidence_atTurnStart) − zhaoAlert_atTurnStart, 0, 2)`。
  - **不得在行动结算后重算**：`A5-WEAKNESS` 本回合把 `轻敌` 推到 68 也只用回合开始值（51 → tier 1）判定，因此 TV1 的 R5 不额外扣 `气 −4`。
  - 只驱动三处：R5-A 的“演过头”判定（`probe≥2` → `气 −4`）、R5-B 的日志档位提示、复盘文本。日志字段名 `probeTier`（仅日志）。
- `depth` 是**存档字段**（T2 §10），只在 R6–R8 写入，`clamp(0,2)`；R9 只读，读取点之一即“`深=2` 且夺营成功 → 轻骑损失 −1 档”（§3 规则 3b）。

### 2.2 第 1–5 回合：只调整，不总攻

| 回合 | 触发条件 | 赵军决策（确定性） | 数值落地 | reasonKey |
|---|---|---|---|---|
| 1 | 恒 | 前哨按兵不动；`zhaoSortie` 保持 `null` | `probe` 按 §2.1 公式；若选 `A1-FEINT` → `备 +1` | `ZHAO_HOLD_POST` |
| 1 | `A1-FEINT` | 出小股接战即收，回报“汉军轻进” | 本回合 `probeOf` 覆盖为 0；`轻敌 +5` 可能抬升下回合档位 | `ZHAO_PROBE_SMALL` |
| 2 | `A2-BRIBE` | 营中小清查、营门加岗 | `备 +1`（每级门槛 −4） | `ZHAO_CAMP_SEARCH` |
| 2 | `A2-INTERCEPT` | 间者暴露但赵军不改变部署 | 无 | `ZHAO_INTERCEPT_MISSED` |
| 3 | `A3-RUSH` | 天亮才见汉军已在道内、“未见大将旗鼓” | `probeOf` 覆盖为 0；`轻敌 +3` 已在行动结算 | `ZHAO_LATE_SEE` |
| 3 | `A3-STEADY` | 已列阵、营备整 | `probeOf` 覆盖为 0；不叠加 `备` | `ZHAO_FORMED_UP` |
| 4 | `formation='背水'` | 垒上鼓噪、指点（史实“大笑”；理由属推断层，交 T9） | 无额外数值，`轻敌 +8` 已结算 | `ZHAO_LAUGH` |
| 4 | `formation='据险'` | 只以弓弩相持，不出 | `probeOf` 覆盖为 0 | `ZHAO_HOLD_ARCHERS` |
| 4 | `formation='半背水'` | 记下“汉军有后队” | 无 | `ZHAO_NOTE_REAR` |
| 5 | `probe≥2` 且选 `A5-WEAKNESS` | 小股试探变真接触 | 额外 `气 −4`（`probe` 取**回合开始值**，§2.1）；本回合刚涨到 68 不触发 | `ZHAO_PROBE_CONTACT` |
| 5 | `A5-PROVOKE` | 回击小队；向营中报“汉军求战” | `备 +1`；日志输出 `probeTier` | `ZHAO_PROBE_ANSWER` |
| 5 | `A5-HIDEBANNER` | 回报“汉军兵少且无大将旗” | 门槛 +4（`hanHiddenBanner`） | `ZHAO_REPORT_FEW` |

**1–5 回合禁止项**：`zhaoSortie` 不得变为 `full`/`partial`；`zhaoMain.committed` 恒 `false`；`guard` 与 `depth` 在 R6 前不变化（`guard` 恒 3、`depth` 恒 0）。高 `轻敌` 只能改 `probe`、`备`、门槛。

### 2.3 第 6 回合：`gateScore` 与三档

```
gateScore = zhaoConfidence
          + (hanShowedWeakness ? 6 : 0)
          + (hanHiddenBanner   ? 4 : 0)
          + (supply < 15       ? 5 : 0)
          − zhaoAlert * 4
          − (hanMain.formation == '据险' ? 6 : 0)
```

| 判定（自上而下短路） | 结果 | 营垒 | 赵军主力 | 第 11 回合上限 | reasonKey |
|---|---|---|---|---|---|
| `turnIndex < 6` | `zhaoSortie` 不变 | — | — | — | `ZHAO_GATE_SKIP` |
| `gateScore ≥ 70` | `full` | `guard=1` | 6/6 出营 | 可历史性胜利 | `ZHAO_GATE_FULL` |
| `55 ≤ gateScore < 70` | `partial` | `guard=2`，派生 `campReserve=2` | 4/6 出营 | 封顶惨胜 | `ZHAO_GATE_PARTIAL` |
| `gateScore < 55` | `none`，`siegeBranch=true` | `guard=3` | 不出营 | 失败 | `ZHAO_GATE_NONE` |

- 判定后立即冻结 `zhaoConfidence`、`gateScore`、`zhaoSortie`；`zhaoMain.committed = (sortie≠'none')`；`zhaoMain.zone→bank`（`none` 时留 `camp`）。
- `campReserve=2` 是 `partial` 的**派生显示量**（留守/2 档），不新增单位、不改 schema（T2 §13、T5 §11 裁决 3）。
- `supply<15` 的 +5 是陷阱项：它抬高空壁，但汉军同时失去进攻能力（T2 §5.1），不构成“刷诱敌”。
- 未达阈值 → 转 §1.5 坚守分支；赵军不提前总攻（G0 裁决 3）。

### 2.4 第 7–11 回合：接战、深度、回救、换旗、溃散

| 回合 | 触发条件 | 赵军决策（确定性） | 数值落地 | reasonKey |
|---|---|---|---|---|
| 6 | `A6-FEIGN` 且 `sortie≠'none'` | 被引，追得更远 | `深 +1`（cap 2） | `ZHAO_DEEP_CHASE` |
| 6 | `A6-FEIGN` 且 `sortie='none'` | 赵军未出壁，无人可引 | 不写 `深`、不改 `zone`；汉军只付 `粮 −3`、`气 −6` | `ZHAO_NO_CHASE` |
| 7 | `sortie∈{full,partial}` | 空壁尽出，接战 | `zhaoMain.engaged=true`、`hanMain.engaged=true`；总攻 `气 −6`（`lineHeld=false` 时 −12，即 ×2）；`zhaoMain.zone→bank`。**若本回合选 `A7-CHARGE`：其 −10 已含总攻 −6（含翻倍口径），本行不再追加任何总攻项**（R-3） | `ZHAO_ENGAGE` |
| 7 | `A7-WITHDRAW`／`A7-HOLD`／`A7-CHARGE` | 按汉军后撤方式决定赵军追深 | `深 +1`／`+0`／`−1`（clamp 0–2） | `ZHAO_DEPTH_1`／`DEPTH_0`／`DEPTH_M1` |
| 7 末 | `lineHeld=true` | 正兵固定住赵军，赵军每回合减员 | `zhaoMain.strength −1` | `ZHAO_ATTRITION` |
| 7 末 | `lineHeld=false`（含 `A7-CHARGE` 的无条件 false） | 赵军不减员，汉军主力 −1 档 | `主 −1`（接战的 −6 已翻倍，不另加第三笔）；若 `A7-WITHDRAW` 已付“踩踏/据险”的 `主 −1`，AI 跳过，不双计 | `ZHAO_NOT_FIXED` |
| 8 | `sortie∈{full,partial}` | 继续逐利；营中只剩 `guard`（`partial` 时 `campReserve=2`） | — | `ZHAO_GRAB_BANNERS` |
| 8 | `A8-WAIT-ALL` | 赵军继续往水边流，离营更深 | `深 +1`（cap 2） | `ZHAO_DEEPER` |
| 8 | `A8-BURN` | 后队回望，回援提前 | `zhaoTurnedEarly=true`、`splitRaid=true` | `ZHAO_TURN_EARLY` |
| 8 | `A8-COMMIT-NOW` 且 `深=0` | 回援太快，转身夹击 | `轻 −2` | `ZHAO_FAST_RESCUE` |
| 8 末 | `lineHeld=true` | 第二回合减员 | `zhaoMain.strength −1` | `ZHAO_ATTRITION` |
| 9 | `captured` 判定见 §3 规则 3 | 回救队列转身；`深=2` 时追到水岸、回救不及 | 成功 → `cutOff=true`；`!lineHeld && 深≤1` → `retaken`；`zhaoTurnedEarly` → 成功后追加 `气 −4`；**`深=2` 且成功 → 攻营的轻骑损失再 −1 档（下限 0）** | `ZHAO_RESCUE`／`ZHAO_CUT_OFF`／`ZHAO_TOO_FAR` |
| 9（坚守分支） | `siegeBranch=true` | 赵军分兵夜袭粮道，不入营接战（R-14） | 按所选结算：`S-NIGHT-SAVE` → `备 +1`；`S-NIGHT-TRAP` → `guard −1`（下限 1）、`备 +1`；`S-NIGHT-IGNORE` → 无额外落地（粮道被抢）。三行都不置 `engaged`、不改 `depth/zone` | `ZHAO_NIGHT_RAID` |
| 9 末 | `lineHeld=true` | 第三回合减员；夺营成功再减员 | `zhaoMain.strength −1`；夺营成功再 −1 | `ZHAO_ATTRITION`、`ZHAO_CAMP_LOST` |
| 10 | `flag` 落定 | 望见赤帜 → 「以为汉皆已得赵王将矣，兵遂乱」（史实） | `flag≠none` → 派生 `demoralized=true`（仅日志） | `ZHAO_FLAGS_SEEN` |
| 11 | 见 §3 规则 7 | 溃散／逃逸／死战 | `routed`、`escaped`、`battleOutcome` | `ZHAO_ROUT`／`ZHAO_ESCAPE`／`ZHAO_LAST_STAND` |

### 2.5 AI 全链示例（历史路径，可直接当单测夹具）

`轻敌 40→40→43→51→68 → gate 74（68+6 示弱）→ full（guard 1）→ R7 接战（有序后撤，`气 −5−6`）→ lineHeld=true → 深 0→1 → 赵军 6→5 → R8 等 → 深 2 → 赵军 5→4 → R9 夺营（`深=2` 减免 → `guard=1` 的 −1 档变 0，轻骑保持 3）→ 赵军 4→3→2 → cutOff → full 旗 → routed → escaped=false`。

## 3. 关键耦合规则

> 本节是 C（T7/T12）实现与 T6 复跑的唯一依据。

1. **夺营前提**（§0 规则 9）：`captured=true` 必须先满足 `zhaoMain.engaged=true` 或 `zhaoMain.routed/escaped=true`；否则 `captured=false` 且**不扣**攻营代价（只按回救/强攻失败计损失）。因此 R6 的 `A6-STORM` 与坚守分支 R7–R9 不存在“占住营垒”。
2. **夺营时点只有三类**：R6（`A6-STORM`，早出，必失败）、R9（`A9-*`，走 `engaged=true` 支）、R10（`A10-STORM` 或 `S-STORM`，强攻，先迫使赵军出营再判）。R7/R8 不产生 `captured`。
3. **夺营判定顺序**（`resolveCamp`）：
   - **3a 前提检查**：不满足规则 1 → `captured=false`，写 `CAMP_PRECHECK_FAILED`，跳过 3b–3d。
   - **3b 攻营成本**：`guard=1 → 轻 −1`；`guard=2 → 轻 −2`；`guard=3 → 轻 −2` 且要求 `轻=3`，否则 `captured=false` 但**仍付 1 档**（`轻 −1`，攻而未下，T2 §2.3 规则 8）。`A9-FIRE` 例外：先 `guard −1`（下限 1），**不扣 `轻`**。**深度减免（R-1）**：R9 的 `A9-FLAGTOWER`／`A9-GATE` 若判定**成功**且 `zhaoMain.depth==2` → 本次轻骑扣减再 −1 档（下限 0；`guard=1` → 0 损失、`guard=2` → 只 −1）。**归零判定（R-7）**：任何攻营扣减后 `轻 ≤ 0` → `hanCavalry.strength=0`、`status='destroyed'`、`captured=false`，写 `CAVALRY_DESTROYED`（不再进入 3c/3d）。
   - **3c 回救**：`engaged && !lineHeld && 深 ≤1` → `retaken=true`、`captured=false`、`轻 −2`（T2 §2.3 规则 2 的逆否 + §13.8 的 depth 口径），并 `hanCavalry.zone` 退回 `hills`；`深=2` → 回救不及，写 `ZHAO_TOO_FAR`。`深=2` 与 3b 的减损不会互相叠加（`深=2` 时本步不触发）。
   - **3d 成功**：`captured=true`、`cutOff=true`；`粮 +8`，其中 `splitRaid` → `+2`、`granaryBurned` → `0`（后者优先）；`气 +12/+8/+6`（旗台／营门／放火），若 `zhaoTurnedEarly` 再 `−4`；赵军 `strength −1`（T2 §2.3 规则 6）；**`guard` 数值保留（存档仍为夺营前档位），仅显示层清零并标“已肃清”**（T5 §11 裁决 2，R-8）。
   - **3e 第 10 回合死线**：`checkHardFail` 用 `turnIndex > 10`；R10 内的 `A10-STORM`/`S-STORM` 仍有效，维护后 `turnIndex` 推进到 11 才判 `camp`（T2 §13.7）。
4. **`flag` 与 `captured` 绑定**：`flag` 只在 `captured=true` 时可非 `none`（T2 §2.3 规则 4）；`!captured` 时三个换旗行动全部不可用。
5. **`flag=full` 的两个前置（N-1）**：`flagCap≠'partial'`、`!zhaoTurnedEarly`。**`intel≥1` 不再是前置**：夺营成功本身已提供换旗所需的营内信息（“壁已在我手”）；`intel<2` 仍由 `escaped = (flag≠'full') || (intel<2) || 留缺口` 把结局封顶为惨胜，`intel==2` 仍是 O4 的合取项——所以放宽不会让无情报线拿历史性胜利。
6. **第 10 回合末（`turnIndex` 推进到 11）**：`!captured` → `failureLocked='camp'` 并**立即**写 `battleOutcome='defeat'`，**不进入 R11**，直接转第 12 回合败因归因（T2 §2.3 规则 12，R-4）。
7. **第 11 回合 `battleOutcome`**：严格按 T2 §6.1 O1–O6 与 §6.2；`routed = captured && flag≠'none' && zhaoMain.strength ≤3`；`escaped = (flag≠'full') || (intel<2) || 选“留缺口”`；`A11-PURSUE` 且追击前 `strength≥3` → `routed=false`；`A11-PINCER` 需 `captured`、`lineHeld`、`主≥2`、`轻≥1`（T3“两边同时压上”），且**不改 zone**（T5 §11 裁决 5）。**强攻口径（N-2）**：`A10-STORM`／`S-STORM` 成功时一律写 `captured=true`、`flag='partial'`、`flagCap='partial'`、`routed=true`，并把赵军 `strength` 钳到 `min(3,·)`；因此上式在 R11 必判 `routed=true`，**不存在“强攻成功但仍 O3 `defeat`”**。强攻成功只保证“已溃散＋营垒在手”，最好也只是惨胜（`sortie≠'full'` 已使四条件缺“诱敌”）。
8. **`routed`/`escaped` 的判决顺序**：先 `routed`，再 `escaped`，再 `resolveBattleOutcome`；同一函数内完成，禁止分帧写入。
9. **第 12 回合隔离**：`turnIndex==12` 时写入非 `reportAttribution`/`score`/`log` 的字段一律抛错（T2 §10 约束 2）。
10. **背水的边界**：`noRetreat=true` 不构成任何胜利条件；它只影响 `轻敌 +8`、门槛 +6（T2 §5.1 已含）、士气损失 ×0.6、轻骑被歼 `气 −25`。单测：`noRetreat=true` 且四条件全 false → 必 `defeat`（T2 §6.4）。
11. **`depth` 的写入与读取分离**：只有 R6–R8 的五个行动写 `depth`（`A6-FEIGN`、`A7-WITHDRAW`、`A7-HOLD`、`A7-CHARGE`、`A8-WAIT-ALL`），R9 只读。读取点为三处：R8 `A8-COMMIT-NOW` 是否安全（`深≥1`）、R9 是否被回救（`深≤1` 且 `!lineHeld`）、R9 夺营成功时是否减免 1 档轻骑损失（`深=2`，规则 3b）。禁止在 R9 改 `depth`；**`depth` 不进 `battleOutcome` 任何条件行**（T2 §2.3 规则 13）。
12. **zone 不变式**（与 T5 §8.5 一致）：`hanCavalry.zone==='camp'` ⇒ `committed===true`；故 R8 只写 `committed`、不写 zone，R6 早出也不写 zone（§0 规则 12）。
13. **R11 的进入与行动集**：先由 `captured` 决定是否进入（`false` → 第 10 回合末已收束，见规则 6），再由 `lineHeld` 决定行动集（`true` → 三项；`false` → 只有 `A11-GAP`／`A11-PURSUE`）。因此“坚守分支 R11 只有两项”“主分支反冲锋后只有两项”都是正常收束；**任何路径都不会出现 R11 无合法行动**（`captured=true` 至少保证 `A11-GAP` 可用；若同时 `气<30` 使 `A11-PURSUE` 也不可用，则只剩 `A11-GAP` 一项，仍非空行动集）。此项不构成“缺选项”，因为 R11 的判定由前三回合的固定成败决定。
14. **坚守分支 R9 的夜袭事件（R-14）**：`siegeBranch=true` 时 R9 **不提供** `S-HOLD`，只提供 `S-NIGHT-SAVE`／`S-NIGHT-IGNORE`／`S-NIGHT-TRAP` 三选一，替换 `S-HOLD` 的当回合结算。三行的 `粮` 均为**含维护的合计**（`IGNORE` 与旧 `S-HOLD` 同数：`粮 −5／气 −2`），引擎不得再追加一次维护（实现拆分：非 secured 时行动结算 `0／−3／−1` ＋维护 `−2`；secured 时行动 0 ＋维护 `−1`）；`supplyLineSecured=true` 时三行 `粮` 统一按维护 −1 计（免疫断粮道，T2 §1.1），差异只剩 `气`／`备`／`guard`。三行都不置 `zhaoMain.engaged`、不改 `depth`／`zone`、不判接战；`zhaoCamp.guard` 只由 `S-NIGHT-TRAP` 减 1 且下限 1；`备` 在第 6 回合门槛后已冻结，不回写 `gateScore`。R7／R8／R10 仍用 `S-HOLD`／`S-BURN`／`S-STORM`。

## 4. 成本校验

### 4.1 逐项对照 T2 §9.1（基础值；`columnMoving` 折扣见 §4.2）

| 行动 | `supply` | `morale` | `zhaoConfidence` | 其他 | 对照 |
|---|---|---|---|---|---|
| `A1-SCOUT` | −4 | 0 | 0 | 来源 +1 | ✓ |
| `A1-FEINT` | −5 | −2 | +5 | `备 +1` | ✓ |
| `A2-INTERCEPT` | −3 | 0 | 0 | 来源 +1、tag `reject`（+`route`） | ✓（`route` 为补） |
| `A2-BRIBE` | −7 | 0 | 0 | 来源 +1、tag `camp`+`reject`、`备 +1` | 部分 ✓（`备 +1` 为补） |
| `A3-RUSH` | −6（`columnMoving` −4） | −4 | +3 | `arriveEarly` | ✓ |
| `A3-STEADY` | −2（`columnMoving` 时实付 0） | 0 | −2 | — | ✓ |
| `A3-SPLIT` | −4（`columnMoving` −2） | −2 | 0 | `secured`、主/轻各 −1 | ✓ |
| `A4-BACKWATER` | 0 | 0 | +8 | `noRetreat` | ✓ |
| `A4-TERRAIN` | 0 | 0 | −8 | — | ✓ |
| `A4-HALF` | −1 | −1 | +2 | — | ✓ |
| `A5-WEAKNESS` | 0 | −5 | +12（`intel=2` +17） | `weakness` | ✓ |
| `A5-PROVOKE` | −2 | −2 | +9 | `备 +1` | ✓ |
| `A5-HIDEBANNER` | 0 | −3 | +6 | `hidden`（门槛 +4） | ✓ |
| `A6-STORM` | −3 | 0 | — | 早出必被回救、`轻 −2` | ✓ |
| `A7-WITHDRAW` | 0 | −8（×0.6 → −5） | — | `深 +1` | ✓ |
| `A7-HOLD` | 0 | −4 | — | `深 +0` | ✓ |
| `A8-WAIT-ALL` | −3 | 0 | — | `深 +1`（R9 `深=2` 再减 1 档损失）、轻骑无额外损失 | ✓ |
| `A8-BURN` | +6 | 0 | — | `轻 −1`、`splitRaid`、`zhaoTurnedEarly` | ✓（S 裁决 5） |
| `A9-FLAGTOWER` | −3／+8 | +12 | — | 按 `guard` 扣轻（`深=2` 且成功再 −1，下限 0） | ✓ |
| `A9-GATE` | −3／+8 | +8 | — | `flagCap=partial` | ✓ |
| `A9-FIRE` | −3／+0 | +6−4＝+2 | — | `轻` 不扣、`guard −1`、`granaryBurned` | ✓（§4.2 口径） |
| `A10-FLAG-ALL` | −1 | +10 | — | `flag=full` | ✓ |
| `A10-FLAG-PART` | −1 | +5 | — | `flag=partial` | ✓ |
| `A10-CALL` | 0 | +7 | — | 需 `intel=2` | ✓ |
| `A11-PINCER` | −3 | −6 | — | `主≥2` 门槛 | ✓ |
| `A11-GAP` | −2 | −2 | — | `escaped` | ✓ |
| `A11-PURSUE` | −5 | −12 | — | 可能逼死战 | ✓ |
| `S-HOLD`（R7／R8／R10；R9 见 §1.5 夜袭表） | −5 | −2 | — | 与 T2 §4 坚守行一致 | ✓ |

**结论**：上表 28 行中，除三处**口径补充**外，数值与 T2 §9.1 完全一致；三处补充分别是 `A2-INTERCEPT` 多 tag `route`、`A2-BRIBE` 多 `备 +1`（均为 T2 未写的枚举/门槛落点，不改数值）、`A9-GATE`／`A9-FIRE` 的 `flagCap` 与得粮口径（T2 未区分夺营方式）。§4.2 补齐 T2 未列的行动（含 R-14 的 `S-NIGHT-*` 事件行）、2 处细化与 4 条新增口径。

### 4.2 T2 未列行动的补充数值

| 行动／口径 | 补充值 | 依据 |
|---|---|---|
| `A1-MARCH` 立即进军 | `粮 −3`；`columnMoving=true` | T2 §9.1“机动 −2~−6”，取偏下沿；`columnMoving` 是“提前开拔、辎重已前运”的可解释结果，净收益＝省 3 粮＋R3 少付 2 粮、弃情报，与 T3“省粮、抢入道”一致 |
| `columnMoving` 的折扣口径 | R3 三个选项各减 2：`A3-RUSH −6→−4`、`A3-STEADY −2→0`、`A3-SPLIT −4→−2`；结果下限 0，**不减士气** | 一次折扣、三条分支同价，避免“只有急进才吃到折扣”的错位；TV2／TV3 均按此口径复算 |
| `A1/A2` 的 `intel` tag 分工 | 斥候→无 tag；截获→`reject`(+`route`)；收买→`camp`+`reject` | T2 §10 的 `intelTags` 枚举含 `reject/camp/flag/route`，但 §9.1 只给了两个 tag；`route` 来自“军令写明从间道绝辎重”，`flag` 留给 T5 的旗台情报（本文不使用） |
| `A6-WAIT` 再等一等 | `粮 −3`、`气 0` | 与 T2 §9.4 第 6 回合 `−3` 对齐；T2 §9.1“观望 −5/−2”指**连续观望**（拖延分支），R6 的“等”只等一日、赵军已出营，故按 −3 且不折士气 |
| `A6-FEIGN` 佯退诱敌 | `气 −6`、`深 +1` | T2 §9.1 只有“佯败 −8”；R6 尚未接战，此动作是“引”不是“败”，取死守 −4 与佯败 −8 之间；`深 +1` 见 T2 §2.3 规则 9 与 §13.8（S 裁决 3 已接受 `A6-FEIGN` 的 +1） |
| `A7-CHARGE` 反冲锋 | `气 −10`（已含总攻 −6）、`深 −1`、无条件 `lineHeld=false` | 取夹击 −6 与追击 −12 之间（T3“一挫即溃、士气断崖”）；`深 −1` 是 T2 §13.8 的明文；`−10` 内已含第 7 回合总攻 −6（R-3），代价补偿放在“放弃以正合”：`lineHeld=false` → 赵军 7–9 回合不减员且汉主 `主 −1`，只换到赵军 `strength −1` |
| `A8-COMMIT-NOW` 现在出击 | `粮 −2` | T2 §9.1“轻骑出动 −3”；不等即省一日的准备消耗，故 −2；其风险由 `深` 判定，不另收费 |
| `A9-GATE` 攻击营门 | `粮 −3`、`气 +8`、`+8 粮`、`flagCap='partial'` | T2 §9.1“夺营 −3、得粮 +8、+12 士气”同一行；营门慢但稳，士气收益低于旗台（+8），以 `flagCap` 封顶作为代价 |
| `A9-FIRE` 放火 | `粮 −3`、`气 +6`、得粮 `+0`、`guard −1`、`轻` 不扣、`flagCap='partial'`、`granaryBurned` | T3“烧掉的是自己马上要用的营垒与粮草”→ 得粮归零；守军自散 → 免攻营伤亡（`轻` 不扣，与 `captured=true` 相容）；旗台烧了 → 换旗封顶 |
| `zhaoTurnedEarly` 的数值后果 | ① R10 `A10-FLAG-ALL`／`A10-CALL` 不可用；② R9 夺营成功后追加 `气 −4` | “回援提前”直接压缩换旗窗口（攻心来不及），并让收队更乱；不用扣 `轻` 来表达，避免“主线烧粮＝轻骑必归零”的过罚 |
| `splitRaid` / `granaryBurned` 的得粮优先级 | `granaryBurned` → `0` 优先于 `splitRaid` → `+2` | `A8-BURN`（及 `S-BURN`）只烧部分辎重、营中残粮仍在；`A9-FIRE` 是营内纵火，两者叠加取 0 |
| `A10-STORM`/`S-STORM` 强攻 | `粮 −3`、`气 −6`、`主 −1`、`粮 +2`、`气 +4`、`flagCap='partial'`；成功写 `routed=true`、赵军 `strength=min(3,·)` | T2 §4 R10“仍可强攻一次”与 §5.4“强攻成功仅得惨胜”；仓促间只能夺残粮，故 +2 而非 +8。`routed`／减档是 N-2 的口径统一（与 `A9-*` 的 `captured` 语义对齐，避免“强攻成功仍判 O3 defeat”） |
| `S-NIGHT-*`（坚守 R9 夜袭） | `SAVE`：合计 `粮 −2`（断粮道 0 ＋维护 −2）、`气 −3`、`备 +1`；`IGNORE`：合计 `粮 −5`（断粮道 −3 ＋维护 −2）、`气 −2`；`TRAP`：合计 `粮 −3`（被抢一部 −1 ＋维护 −2）、`气 −4`、`guard −1`（下限 1）、`备 +1` | T2 §4 的坚守行只有“每回合 `粮 −5／气 −2`”，没有夜袭事件；三行是 S 裁决（R-14）为消除 R9 水回合给的唯一事件，代价方向与 T2 的维护／断粮道一致（`IGNORE` 就是原 `S-HOLD`）。`备` 在第 6 回合门槛后已冻结（T2 §1.2），只作复盘/叙事；SAVE／TRAP 的真实代价因此落在 `气`（与 TRAP 的 `粮 −3`）上，T6 需观察其强弱（§12.4） |
| `A7` 据险后撤 / 背水踩踏的 `主 −1` | 无直接数值 | T3 两条“失败/边界”的落地；不新增资源项，只动 T2 已有的 `strength` 档 |

### 4.3 R8“分兵烧粮”支配检查

- **主线（`full` 空壁，`guard=1`，`深=2`）不烧粮**：R9 直取本应 `轻 −1`，`深=2` 减免后**轻骑 0 损失（保持 3）**、得粮 `+8`、`flag` 可到 `full`。
- **主线烧粮**：R8 `粮 +6`、`轻 3→2`（分兵）、`guard` 已在下限 1 不再降；R9 得粮 `+8→+2`（`splitRaid`），`guard=1` 的 `−1` 档被 `深=2` 减免 → `轻` 不再降（停 2）；`zhaoTurnedEarly` 封死 R10 全换旗/喊话并把 `气` 再压 4。**净：`粮` 0（+6 与 −6 相抵）、`轻 −1`、`气 −4`、换旗封顶 → 最好也只是惨胜**，严格劣于不烧（R-1 之后差距更大：不烧是 0 损失）。
- **坚守分支（`guard=3`）现在有两条出口（R-14 后）**：① R8 `S-BURN` 把 `guard 3→2`（代价 `轻 −1`，净 `粮 +6`），使 R10 强攻从“必败”变为“成功（仅得惨胜）”；② R9 `S-NIGHT-TRAP` 把 `guard −1`（`guard=3 → 2`；代价 `粮 −3／气 −4／备 +1`），同样打开 R10 强攻。①是“早投资、顺带拿粮”，但要求 `轻 ≥2` 且只能 R8 用；②是“错过 R8 后的补救”，但 `guard≤2` 时减守买不到任何东西（`S-STORM` 只看 `guard≤2`）——**TRAP 只在 `guard=3` 时有意义**，两出口互为后备而非互相支配。此分支 `S-BURN` 不置 `zhaoTurnedEarly`（赵军未出营、无回援队列可提前），`S-NIGHT-TRAP` 也不改 `guard` 以外的赵军状态。
- 结论：**不构成支配策略**，是“主线净负、失败分支救命”的专用工具；保留 S 裁决的 `supply +6 / 轻 −1`。文案须写成“救急不救穷”（T8）；R9 的 `TRAP` 同样不是免费午餐（`粮 −3／气 −4`），不得写成“白拿守备”。

## 5. 测试向量（5 条，可手算）

> 记法：每串数值的**首值为初始值**，其后按回合顺排；`粮/气/轻敌` 均为回合末值（已含维护；坚守分支含断粮道 −3，`S-NIGHT-SAVE` 的该回合为 0）。全部路径不触发随机。**记账终点**：TV1、TV2、TV5-A 记到实际最后一回合；TV3 在 R9 硬失败后收束；TV4 与 TV5-B 在第 10 回合末收束（`!captured` → 不进入 R11，R-4/R-5）。因此 TV3／TV4／TV5-B 都没有 R11 行。

### TV1 历史路径 → `historical`

`R1 斥候 → R2 截获 → R3 急进 → R4 背水 → R5 示弱 → R6 再等 → R7 有序后撤 → R8 等 → R9 直取旗台 → R10 全换旗 → R11 夹击 → R12 先知与条件`

- `粮`：60→54→49→41→39→37→32→30→25→28→25→**20**
- `气`：55→55→55→51→51→46→46→35→35→47→57→**51**
- `轻敌`：40→40→43→51→**68**；第 6 回合 `gate = 68 + 6（示弱）= 74 → full`，`guard=1`（`intel=2`、`备=0`、无据险）——与 T2 §9.4 修正后的 68／74 一致
- `深`：R6 0 → R7 有序后撤 **1** → R8 等 **2**
- `lineHeld`（R7 末）：`气 35 ≥25` 且 `背水` → `true`；赵军 `6→5（R7）→4（R8）→3（R9 减员）→2（夺营 −1）`
- R9：`深=2`（回救不及，不触发 `retaken`）；`guard=1` 本应 `轻 −1`，`深=2` 减免后 **`轻 3 不变`**（R-1）；`captured=true`、`粮+8`、`气+12`；`flagCap` 保持 `none`；`guard` 数值保留、显示清零（R-8）
- R11：`routed=true`（`strength 2 ≤3`）；`escaped=false`（`flag=full`、`intel=2`、未留缺口）；四条件全齐；`costHit=false`（`粮 20 ≥15`、`气 51 ≥30`、轻骑损失 **0%** <50%）
- **断言**：`battleOutcome='historical'`；评分 = 条件准备 40（16+12+8+4）＋代价控制 **30**（10+12+**8**）＋归因 25 ＝ **95（甲）**（T2 §8.1 校准值同步改为 95）

### TV2 不侦察 → 最多 `pyrrhic`

`R1 立即进军 → R2 不查 → R3 急进 → R4 背水 → R5 示弱 → R6 再等 → R7 有序后撤 → R8 等 → R9 直取旗台 → R10 部分换旗 → R11 夹击`

- `粮`：60→55→53→47→45→43→38→36→31→34→31→**26**
- `气`：55→55→55→51→51→46→46→35→35→47→52→**46**
- `轻敌`：40→40→43→51→63（`intel=0` → 示弱只 +12）；`gate = 63 + 6 = 69 → partial`，`guard=2`
- `深`：0→1（R7）→2（R8）；R3 的 `粮` 47 已按 `columnMoving` 折扣（−6→−4）复算
- R9：`guard=2` 本应 `轻 −2`，`深=2` 减免后 **`轻 3−1 = 2`**（R-1）；`captured=true`、`intel=0`
- R10 可用行动（N-1 后）：**`A10-FLAG-ALL`＋`A10-FLAG-PART` 两个**（`flagCap='none'`、`!zhaoTurnedEarly`）；`A10-CALL` 仍不可用（`intel<2`）。本向量仍取 `A10-FLAG-PART` → `flag=partial`，与 §12.2 基线一致；**若改取 `A10-FLAG-ALL`**：`flag=full`、R10 末 `气 57`、R11 后 `气 51`（基线 46）、`粮` 不变 26；`escaped` 仍为 `true`（`intel<2`）→ 终局仍 `pyrrhic`，评分 18＋31（15+12+4）＋10＝**59（丁）**
- R11：`routed=true`（`strength 2`，PINCER 前）；`escaped=true`（基线取 `flag=partial`；即使 R10 改取全换旗，`intel<2` 仍使它为真）；四条件缺“情报”（`intel=0`）
- **断言**：`battleOutcome='pyrrhic'`，且不存在任何 `intel=0` 的 `historical` 路径（`intel==2` 是 O4 合取项）；**R10 恢复的两个可用行动都改变不了这一点**——全换旗只多 5 气，封顶仍来自 `intel<2 → escaped=true`
- 对拍值（交 T6 §8.2 同步）：准备 0+6+**8**+4＝18；代价 15+7+**4**＝26；归因 10 → **54（丁）**（按 `FLAG-PART` 基线；`FLAG-ALL` 旁路为 59）

### TV3 只背水 → `defeat`

`R1 立即进军 → R2 不查 → R3 稳步 → R4 背水 → R5 藏旗鼓 → R6 再等 → R7 死守河岸 → R8 现在出击 → R9 直取旗台`

- `粮`：60→55→53→51→49→47→42→40→**36**（R3 实付 0：基础 −2 被 `columnMoving` 折掉）；R9 结算并维护后 `31`
- `气`：55→55→55→55→55→52→52→**42（R8 末）→17（R9 轻骑被歼 −25）**
- `轻敌`：40→38→46→52；`gate = 52 + 4（藏旗鼓）= 56 → partial`，`guard=2`
- `深`：R6 0 → R7 死守 **0** → R8 现在出击遇 **`深=0`** → `轻 3→1`
- R7 `lineHeld=true`（`气 42`、背水），但窗口最差（`深=0`）
- R9 直取：`guard=2` 需 `轻 −2` → `1−2 → clamp 0` → **`status='destroyed'`、`captured=false`**（R-7：扣减后 `轻≤0` 即写 destroyed 并取消夺营，不再进入回救/成功分支）
- **断言**：`failureLocked='cavalry'` → `battleOutcome='defeat'`；证明“背水只提供不崩，不提供胜利”（T2 §6.4），也证明 `深=0` 时早出必吃回援；`深=0` 时 R-1 的减免不生效

### TV4 拖延／坚守 → `defeat`

`R1 佯攻 → R2 不查 → R3 稳步 → R4 据险 → R5 挑衅 → R6 再等 → R7–R10 对峙待变 →（第 10 回合末收束）`

- `轻敌`：40→45→43→35→44；`gate = 44 − 8（备 2）− 6（据险）= 30 → none`，`guard=3`、`siegeBranch=true`
- `粮`：60→53→51→47→45→41→36→31→26→21→**16**（R7 起每回合 −5，只记到 R10 末）
- `气`：55→53→53→53→53→51→51→49→47→45→**43**（`S-HOLD` 的 −2/回合；无 R11 行）
- **R9 记账（R-14 后）**：本向量把 R9 记为 `S-NIGHT-IGNORE`（与旧 `S-HOLD` 同数：`粮 −5／气 −2`），故 `粮 26→21`、`气 47→45` 不变。R9 现在另有 `S-NIGHT-SAVE`（`粮 −2／气 −3`）与 `S-NIGHT-TRAP`（`粮 −3／气 −4／guard −1`）两个可选行动；本向量是“被动消耗”路径，取 `IGNORE` 才是它的教学点，另两条会改变后续数字（见 §12.5）。
- R10 末：`captured=false`（R7–R9 无夺营行动）→ 维护后 `turnIndex=11 > 10` → `failureLocked='camp'` → **立即写 `battleOutcome='defeat'`，不进入 R11**（R-4）
- 缺粮注记：R10 结算后 `粮 16 <20` → 缺粮自“下一回合”起才追加 `气 −3`；第 10 回合末已收束，故该 −3 不适用于本向量
- **断言**：`battleOutcome='defeat'`（O1 短路，`failureLocked='camp'`）；等待与拖延每回合 −5 粮＋`备` 升级，不是免费选项
- **记账口径（R-5）**：本向量只记到 R10 末，`粮 16／气 43`；旧稿的 R11 `11／38` 一行已删除，不存在“粮按 `S-HOLD`、气按 `GAP`”的混记

### TV5 第 10 回合夺营成功 vs 未夺营（最小对照对）

两条路径只在 R8 一个行动上不同（R1–R7 同 TV4，R7 末 `粮 31`、`气 49`）：

| 项 | TV5-A（`S-BURN`） | TV5-B（`S-NIGHT-IGNORE`） |
|---|---|---|
| R8 | 分兵烧粮：`粮 +6`、`轻 3→2`、`guard 3→2`、`splitRaid=true`；**`S-BURN` 替换 `S-HOLD`，不另扣 `气 −2`**（R-6）；维护 −5 → 回合末 `粮 32`、`气 49` | 对峙：`粮 −5`、`气 −2` → 回合末 `粮 26`、`气 47` |
| R9 | `S-NIGHT-IGNORE`（等价旧 `S-HOLD`）：`粮 −5`、`气 −2` → `粮 27`、`气 47` | `S-NIGHT-IGNORE`（等价旧 `S-HOLD`）：`粮 −5`、`气 −2` → `粮 21`、`气 45` |
| R10 | `S-STORM`：先 `engaged=true`（迫使出营，满足夺营前提）→ `guard 2 ≤2` 且 `主 3≥2` → **`captured=true`**、`flag=partial`、`flagCap=partial`、`routed=true`、赵军 `strength→3`、`粮 −3+2`、`气 −6+4`、`主 3→2`；**不再扣 `气 −2`**；维护 −5 → 回合末 `粮 21`、`气 45` | `S-STORM`：`guard=3` → 直接失败、`captured=false`、`主 3→2`、`气 −6`、`粮 −3`；**不再扣 `气 −2`**；维护 −5 → 回合末 `粮 13`、`气 39` |
| R10 末检查 | `captured=true` → **不锁 `camp`**，进入 R11 | `!captured` 且 `turnIndex=11 > 10` → **`failureLocked='camp'`、`battleOutcome='defeat'`，不进入 R11** |
| R11 | `A11-GAP`（`lineHeld=false`，PINCER 不可用）：`粮 −2`、`气 −2` → `粮 19`、`气 43`，维护 −5 → **`粮 14`／`气 43`**；`escaped=true`、`routed && flag=partial` → **`pyrrhic`** | 无 R11（第 10 回合末已收束） |
| 断言 | `failureLocked=null`、`battleOutcome='pyrrhic'` | `failureLocked='camp'`、`battleOutcome='defeat'` |

- `粮`：A ＝ 60→53→51→47→45→41→36→31→32→27→21（R11 后 14）；B ＝ 60→53→51→47→45→41→36→31→26→21→13（到此收束）
- `气`：**只保留一套**（R-6）：A ＝ 55→53→53→53→53→51→51→49→**49**→47→45（R11 后 43）；B ＝ 55→53→53→53→53→51→51→49→**47**→45→39（到此收束）
- **断言要点**：`turnIndex > 10` 是“第 10 回合仍可夺营”的唯一死线口径（T2 §13.7）；两条路径的差异全部来自 R8 一个行动的 `guard` 值，可单测直接对拍；A 分支的 R11 只有 `GAP`/`PURSUE` 是 `lineHeld=false` 的必然结果（§3 规则 13），B 分支根本没有 R11（R-4）。旧稿 A 的 `气 47／43` 与“43 vs 41 两套数”均已作废。
- **R9 记账（R-14 后）**：两条向量都把 R9 记为 `S-NIGHT-IGNORE`（与旧 `S-HOLD` 同数），故上表所有数字**不变**；R9 现在另有 `S-NIGHT-SAVE`／`S-NIGHT-TRAP` 两个可选行动。旁路提示（T6 复跑时验证）：TV5-A 若在 R9 改选 `S-NIGHT-SAVE`，R9 末为 `粮 30／气 46`，R11 后约 `粮 17／气 42`；TV5-B 若改选 `S-NIGHT-TRAP`（`guard 3→2`），R10 `S-STORM` 即可成功 → 进入 R11，终局约 `粮 10／气 36`、`pyrrhic`（R10 末 `粮 17<20` → 缺粮自 R11 起 `气 −3` 已计入）——即“R8 没烧粮”也有了补救出口，B 的 `defeat` 不再是唯一结局，但本表仍以 `IGNORE` 为基线（该路径的教学点就是“干耗到死线”）。

## 6. 支配策略检查与调参建议

逐行动检查“是否存在一个状态使它是唯一最优”；只在**所有状态**都最优才算严格支配。

| 可疑项 | 判定 | 依据 | 处理 |
|---|---|---|---|
| `A1-SCOUT` 斥候 | 不是支配，但接近“必要”：单回合只能取一个情报源，`intel=2` 只能由“斥候+截获”或“斥候+收买”凑出（截获与收买同在第 2 回合，二选一） | `intel==2` 是 O4 合取项；斥候代价 4 粮 + 1 个行动机会，且不保证任何后续结果 | 保留（T2 §9.2 已把“不侦察”定为惨胜上限）。**调参建议（交 T6）**：若复跑发现终局 `粮` 从不逼近 15，则情报价格不咬人 → 斥候改 −5，或把惨胜阈值上移到 `supply<18` |
| `A4-BACKWATER` 背水 | 不是支配：`noRetreat` 零贡献于胜负，R7 踩踏与“轻骑被歼 −25”是反向代价 | T2 §6.4 单测：`noRetreat=true` 其余全 false → 必 `defeat` | 保留 |
| `A8-BURN` 烧粮 | 主线严格劣于不烧（§4.3），仅坚守分支必需 | 净 `粮 0`、`轻 −1`、`气 −4`、换旗封顶（R-1 后主线不烧是 0 损失，差距扩大） | 保留（S 裁决 5）；文案须写成“救急不救穷” |
| `A8-WAIT-ALL` 等 | **修 R-1 后不再是严格劣**：`深=0` 时等待是唯一安全解（早出 `轻 −2`）；`深=1` 时 1 粮换 R9 的 1 档轻骑（`深→2` 减免）。**残留冗余**：`深` 已为 2（R6 佯退＋R7 后撤）时，等待与早出同效而多付 1 粮 | §3 规则 11 的三个读取点；TV1 的 `深 1→2` 正是“1 粮换 1 档” | 保留；`深=2` 的等待冗余**接受并记录**（R-2），不为消灭它新增资源 |
| `A9-FLAGTOWER` 直取旗台 | 不是支配：`guard=3` 且 `轻<3` 时必失败；`zhaoTurnedEarly` 时少 4 气并封死全换旗；`深=2` 的减损只作用于成功分支，救不了“打得下但守不住” | T2 §2.3 规则 8、§3 规则 3b/3c/3d | 保留 |
| `A7-CHARGE` 反冲锋 | **高风险／接近陷阱（R-3 文案裁决）**：不再是“换 1 档赵军”的等价取舍——`−10` 已含总攻 −6，且**无条件** `lineHeld=false` → 赵军 7–9 回合不减员、汉主 `主 −1`、`深 −1`（R8 至多 `深≤1`）→ R9 `!lineHeld && 深≤1` 必 `retaken`；赵军那 1 档减员补不回窗口 | §0 规则 10、§1.2、§2.4、§3 规则 3c/11 | **保留选项与数值**（S 裁决：不改数值、不删选项）；T8 必须写明确警告“**选它即放弃正兵固定，R9 夺营风险极高（基本必被回救）**”，不得写成“换 1 档赵军的取舍”。T3 的 R7-C 意图不在本轮改动范围 |
| `A9-FIRE` 放火 | 不是支配：得粮 0、换旗封顶，只换“`轻` 不扣”；只有“R11 还要用轻骑”时才值 | §3 规则 3b 的例外口径 | 保留；与 `A9-GATE` 构成“保兵 vs 保粮”的取舍 |
| `A10-CALL` 喊话 | 条件支配：仅 `intel==2` 且未回援时优于部分换旗 | `intel==2` 需两个行动的前置投资；`zhaoTurnedEarly` 时失效 | 保留；N-1 后 `intel<2` 时 `A10-FLAG-ALL` 已可用，`A10-FLAG-PART` 只在 `flagCap='partial'` 或 `zhaoTurnedEarly` 时才是唯一解 |
| `A11-PINCER` 夹击 | 不是支配：有 `lineHeld` 与 `主≥2` 门槛，`lineHeld=false` 或 `主=1` 时不可用 | T3“两边同时压上”；T2 §2.3 规则 5 | 保留（S 裁决 5 要求保留 `主≥2` 门槛） |
| `A11-PURSUE` 追击 | **存在弱支配**：追击前 `strength≥3` 必 `routed=false`（T2 §2.3 规则 7）；`strength≤2` 时与夹击同结局但多付 6 气 2 粮 | 见左 | **保留第三选项（S 裁决 5），数值交 T6 纸面原型复核**：若仍弱支配，按 T3 §5 裁决 4 只调代价、不删选项——可选路径为 ① 追击的 `粮` 由 −5 提到 −7；或 ② 追击前 `strength≥3` 时改为 `routed=false` 但仍写 `escaped=true`（战果变差而非全废）；或 ③ 夹击的 `气` 由 −6 降到 −4，让“稳赢”更贵 |
| `A6-STORM` 立即夺营 | **高风险陷阱**：`engaged=false` → 按 §0 规则 9 必失败，`轻 −2`，之后 R9 夺营必被歼 | T2 §2.3 规则 1+10；T2 §9.2 已把“早出被回救、轻骑被歼”列为预期失败路径 | **保留，不改半成功（S 裁决 4）**；T8 必须在该选项写明警告“早出必被回救、轻骑重创”，复盘页把 `CAVALRY_DESTROYED` 标成必然后果 |
| 全程龟缩（据险＋不示弱＋不奇兵） | 不是支配：`gate≈30 → none → 拖垮`（T2 §9.2） | T2 §9.2、§5 TV4 | 保留 |
| 无情报速攻（挑衅＋早出） | 不是支配：`cavalry` 锁定 | T2 §9.2、§5 TV3 | 保留 |

**N-1 后的换旗梯度**：`A10-FLAG-ALL` 在 `intel<2` 时也可用，与 `A10-FLAG-PART` 终局同为 `pyrrhic`，但 `气 +10` 高于 `+5`。故 **`intel<2` 且 `flagCap='none'` 且 `!zhaoTurnedEarly`** 时，`FLAG-PART` 只是“少 5 气”的下位选择；`intel==2` 时它还会把结局从 `historical` 压到 `pyrrhic`（`flag≠full` → `escaped=true`）。`FLAG-PART` 的独立价值只在 `flagCap='partial'`／`zhaoTurnedEarly` 的封顶状态——这正是 S 为消除 TV2 强制单行动接受的条件梯度；若 T6 判它在无封顶时仍是纯下位，按 §6 只调数值（例如把 `FLAG-PART` 的 `粮` 改 0 或 `气` 提到 +6），不删选项。

**结论**：不存在“单一策略稳定拿历史性胜利”的免费最优。G1 复审的 R-1（`深` 主线落点）已消除一处阻断；`A7-CHARGE` 按 R-3 只做口径修正，实际已接近纯陷阱（§6 不再称其为“取舍”）；`A8-WAIT-ALL` 降为“有条件最优 + 已记录残留冗余（`深` 已 max 时）”；`A6-STORM`、`A11-PURSUE` 仍按 S 裁决保留。R-14 后坚守分支 R9 有了三选一；N-1 后 `intel=0` 的 R10 恢复两个换旗行动，但无情报线的上限仍是惨胜。剩余可调项见 §7 与 §12 的 T6 复跑清单。

## 7. 开放问题（已裁决，见 §11）

1. **T6 纸面原型复跑四项**（数据依赖，不需新裁决）：`A2-BRIBE` 的 `备 +1` 是否让“收买”完全无人选（若是 → `备 +0`、`粮 −6`）；`columnMoving` 的 −2 折扣是否让 R1“立即进军”过强（若是 → 折扣只给 `A3-RUSH`，或 `A1-MARCH` 改 `粮 −4`）；`A11-PURSUE` 的代价（§6 三条路径）；惨胜阈值 `supply<15`／`morale<30`（T2 §13.3 已定暂定）。四项都不删选项、不改剧情，按 §6 口径调数值即可。
2. **坚守分支 R11 只剩两个行动（G1 复审后已收口，R-4）**：`!captured` 的路径在第 10 回合末即收束，**根本不进入 R11**；`captured=true`（`S-STORM` 成功）时 `lineHeld=false`，`A11-PINCER` 不可用，R11 只有 `A11-GAP`／`A11-PURSUE`（`气<30` 时再少一项，只剩 `A11-GAP`；不是空行动集）。这是失败分支的正常收束（§3 规则 13），不构成软锁；若 S 要求 R11 恒有 3 个可用行动，需放宽 PINCER 的 `lineHeld` 条件——那是改 T2 规则，超出 T4 权限。
3. **R6 早出的 zone 表现**：为守住 T5 §8.5 不变量 3（`zone==='camp'` ⇒ `committed`），本表 `A6-STORM` 不改 `zone`（§0 规则 12）。若 T5 要显示“进营—被逐出”的过程，需 T5 把该不变量放宽为 `committed || retaken`，再让本表补 `camp→hills` 两笔写入。

## 8. S 裁决已落实（七条）

| # | 裁决 | 落实位置与做法 |
|---|---|---|
| 1 | 接战士气只按“首次接战/主动压上”计一次，R8–R10 不重复扣（T2 §1.1 新口径） | §0 规则 10 写成两处清单：R7 总攻 −6（`lineHeld=false` 时 −12）＋R11 `A11-PINCER` −6；`A7-CHARGE` 的 −10 **已含总攻 −6**（G1 复审 R-3 进一步写死），不叠加；§1.3 各行的 `气` 增减里没有接战 −6；§2.4 R7 行明写“不再追加任何总攻项” |
| 2 | T2 §9.4 R6 的 `zhaoConfidence` 改为 68、门槛 74 | §2.3 公式与 TV1 的 `轻敌` 序列（40→40→43→51→68，`gate=74`）、§2.5 全链示例、§5 TV1 均按 68／74；原开放问题里“R6 `轻敌` 与门槛不自洽”一条已随 T2 勘误关闭，全文只保留 68／74 这一组数值 |
| 3 | `zhaoMain.depth` 写入扩展：R6 +1、R7 +1/0/−1、R8 等待 +1，clamp 0–2；接受 `A6-FEIGN` 的 +1 | §0 规则 8、§3 规则 11 写成“五个写入点”（`A6-FEIGN`、`A7-WITHDRAW`、`A7-HOLD`、`A7-CHARGE`、`A8-WAIT-ALL`），R9 只读；§2.4 补 `A6-FEIGN` 与 `ZHAO_NO_CHASE` 的边界行。**G1 复审 R-1 补第三读取点**：`深=2` 且 R9 夺营成功 → 轻骑损失 −1 档（§3 规则 3b） |
| 4 | `A6-STORM` 保留为“高风险陷阱”，不改半成功；T8 必须警告“早出必被回救、轻骑重创” | §1.2 该行直接写死失败链路与 T8 警告义务；§6 表格“保留，不改半成功”；§10 交接再次点给 T8 |
| 5 | `A11-PURSUE` 保留第三选项；`A11-PINCER` 保留 `主≥2`；数值交 T6 复核，仍弱支配则只调代价 | §1.3 两行条件保留原样；§6 该行给出三条调参路径并声明“不删选项”；§7 第 1 条列为 T6 复跑项 |
| 6 | `A9-*` 走 `engaged=true` 分支即满足夺营前提；不伪造 `routed/escaped`；只有强攻成功分支才先迫使赵军出营 | §0 规则 9 明写分工；§3 规则 2 列出三类夺营时点；§1.5 `S-STORM` 与 §1.5 R10 补充行均写成“先置 `engaged=true` → 再判夺营 → 成功后才写 `routed`” |
| 7 | 新增/确认字段进 Schema addendum，交由 S 回填 T2/T5 | 新增 §9：5 个存档字段（`columnMoving`、`flagCap`、`zhaoTurnedEarly`、`splitRaid`、`granaryBurned`）、5 个派生量（`probe`、`campReserve`、`campStatus`、`bankDepth`、`demoralized`）、1 组仅日志键，逐项给类型/默认值/归属/C 需求 |

## 9. Schema addendum（交 S 回填 T2/T5）

> 本节只声明**本表用到的字段契约**，不修改 T2/T5 文件。三类分开：**存档字段**（进 `GameState`）、**派生量**（纯函数，读时算）、**仅日志**（只写 `log[]`）。`version` 保持 1：新增字段都有默认值，旧档按默认值补齐即可，不需要迁移。

### 9.1 新增存档字段（T2 §10 需回填 5 行）

| 字段 | 类型 | 默认值 | 写入点 | 读取点 | C 是否需要 |
|---|---|---|---|---|---|
| `columnMoving` | bool | `false` | `A1-MARCH` | R3 三个选项的 `supply` 折扣（§4.2） | 是（写入 + 单测断言 R3 三条分支） |
| `flagCap` | `'none'｜'partial'` | `'none'` | `A9-GATE`、`A9-FIRE`、`A10-STORM`、`S-STORM` | `A10-FLAG-ALL` 的可用条件（§3 规则 5） | 是 |
| `zhaoTurnedEarly` | bool | `false` | `A8-BURN`、`A9-FIRE`（`S-BURN` **不写**） | R10 `A10-FLAG-ALL`／`A10-CALL` 可用条件；R9 夺营成功后的追加 `气 −4` | 是 |
| `splitRaid` | bool | `false` | `A8-BURN`、`S-BURN` | R9 夺营得粮 `+8 → +2`（§3 规则 3d） | 是 |
| `granaryBurned` | bool | `false` | `A9-FIRE` | R9 夺营得粮 `→ 0`（优先于 `splitRaid`） | 是 |

可直接粘进 T2 §10 的 `GameState`（保持字段顺序与缩进风格）：

```
  columnMoving       bool     = false
  flagCap            string   = 'none'    'none'|'partial'
  zhaoTurnedEarly    bool     = false
  splitRaid          bool     = false
  granaryBurned      bool     = false
```

### 9.2 已有字段的新用法（不改结构，只需 C 按本文接线）

| 字段 | 归属 | 本表新增用法 |
|---|---|---|
| `zhaoMain.depth` | T2 存档（T2 §2.2、§2.3 规则 9、§13.8） | 五个写入点 + R8/R9 **三个读取点**（§3 规则 11，含“`深=2` 且夺营成功 → 轻骑损失 −1 档”）；`clamp(0,2)`；不进 `battleOutcome` |
| `hanCavalry.committed` | T2 存档 | R8 三个行动写 `true`；`A6-STORM` **不写**（保留 R8 再抢跑，§1.2） |
| `hanCavalry.zone` | T2 存档 | 只在 R9 夺营执行时 `hills→camp`；`retaken` 退回 `hills`；R11 不改（§0 规则 12） |
| `zhaoMain.engaged` | T2 存档 | R7 总攻置 `true`；`A6-STORM` 保持 `false`（这正是它必败的原因）；`S-STORM`/`A10-STORM` 先置 `true` 再判夺营 |
| `zhaoMain.cutOff` | T2 存档 | R9 夺营成功置 `true`（§3 规则 3d） |
| `zhaoCamp.guard` | T2 存档 | R6 门槛定档；`A8-BURN`/`S-BURN` 各 −1（下限 1）；**`S-NIGHT-TRAP` −1（下限 1，R-14）**；**夺营成功后数值保留、仅显示层清零并标“已肃清”**（T5 §11 裁决 2、R-8） |
| `zhaoCamp.flag` / `captured` / `retaken` | T2 存档 | 只在 R9/R10 写；`retaken` 时 `captured` 复位 |
| `hanMain.lineHeld` | T2 存档 | R7 末一次性判定；R8/R9/R11 只读 |
| `intelTags` | T2 存档 | `A2-INTERCEPT` 补 `route`、`A2-BRIBE` 补 `camp`（§4.2） |
| `arriveEarly`、`supplyLineSecured`、`hanShowedWeakness`、`hanHiddenBanner`、`siegeBranch`、`gateScore` | T2 存档 | 沿用 T2 定义，本表只写不读（除 `gateScore` 的 TV 断言） |

### 9.3 派生量（不入存档，纯函数）

| 派生量 | 类型 | 规则 | 归属 / C 是否需要 |
|---|---|---|---|
| `probe` | int 0–2（日志里记 `probeTier`） | `probeOf(stateStart, action)`，见 §2.1；**取回合开始值**（R-13），四个行动覆盖为 0 | T4 定义、T5 不显示；C 需要（纯函数 + 单测，含“结算后不重算”） |
| `campReserve` | int（0／2） | `full→0`、`partial→2`、`none→0`、未定→0 | T5 派生（§8.3）；C 需要 |
| `campStatus` | enum | `captured`→已夺；`retaken`→回救；未定→未空壁；`full`→空壁；`partial`→半空；`none`→坚守 | T5 派生；C 需要 |
| `bankDepth` | 0／1／2 | 由 `zhaoMain.depth` 派生（2 临水／1 中段／0 近壁） | T5 派生；C 需要 |
| `demoralized` | bool | `flag≠'none'` 时为真，用于 R10 叙事与复盘断言 | 仅显示/日志；C 不需要存档，只需只读函数 |

### 9.4 仅日志（不进 `GameState`）

- 事件 `reasonKey`：`ACT_*`、`MOD_*`、`ZHAO_*`、`CAMP_PRECHECK_FAILED`、`CAMP_CAPTURED`、`CAMP_RETAKEN`、`CAVALRY_EARLY_LOSS`、`CAVALRY_DESTROYED`、`LINE_HELD_TRUE`／`LINE_HELD_FALSE`、`ZHAO_NO_CHASE`、`ZHAO_NIGHT_RAID`、`BATTLE_OUTCOME`、`SIEGE_OUTCOME`、`ATTR_CONTRADICTION`。坚守 R9 三行分别是 `ACT_SIEGE_NIGHT_SAVE`／`ACT_SIEGE_NIGHT_IGNORE`／`ACT_SIEGE_NIGHT_TRAP`（R-14）。T12 追加的引擎键：`ACT_STORM_CAMP`、`MOD_SIEGE_RAID`、`MOD_FAILURE_LOCKED`、`MOD_EARLY_END`、`MOD_STARVATION`、`CAMP_ATTACK_COST`、`CAMP_ATTACK_FAILED`。
- 日志字段：`turnIndex`、`phase`、`field`、`oldValue`、`newValue`、`reasonKey`（T2 §10 约束 3 已要求）。
- `probeTier` 文本档位（`0/1/2` 的中文标签由 T8 给，不进存档）。

### 9.5 回填清单

- **T2（§10 schema）**：加 §9.1 的 5 行；在 §2.2 的关键布尔/枚举表补 `flagCap`、`zhaoTurnedEarly`、`splitRaid`、`granaryBurned`、`columnMoving` 的取值与含义；`clamp` 规则不变（都是 bool/枚举，无需数值钳制）。
- **T5（§8.3 派生视图）**：`campStatus` 可读 `flagCap`／`zhaoTurnedEarly`（例如换旗按钮可用性提示），但不新增棋子或区域；`bankDepth` 继续由 `depth` 派生；R11 箭头层按“PINCER＝前压＋下壁、PURSUE＝追击出境、GAP＝让路”出图，不改 zone。
- **T2（坚守分支 R9，R-14；本轮不改 T2，仅列建议）**：T2 §4 的坚守替代行仍是“每回合 `粮 −5／气 −2`”的基准；T4 把 R9 换为夜袭三选一（合计 `粮 −2／−5／−3`，`气 −3／−2／−4`，`粮` 已含维护）。S 若要逐回合对齐，可在 T2 §4 的坚守行补一句“R9 由 T4 的夜袭事件替换，其 `粮` 含维护”；不新增字段，`zhaoAlert`／`zhaoCamp.guard` 沿用既有范围。

## 10. 交接

- **T5**：`depth` 已按 §11 裁决接进 R6–R9；`campReserve=2` 只作 `partial` 的派生显示量；`A11-PINCER`／`A11-PURSUE` 都不改 zone，只出箭头；R8 只写 `committed`、R9 才写 `hills→camp`（与 §8.2 对齐）；`A6-STORM` 不改 zone（§7 第 3 条）。
- **T6**：纸面原型至少走 TV1、TV3、TV4、TV5 四条；每回合记 `粮/气/轻敌/深` 四数与 `guard`、`lineHeld`、`captured`、`flag` 四布尔；复跑 §7 第 1 条的四项并回报是否需要按 §6 调参；**G1 复审后必须按 §12 的新数值对拍**（TV1 轻 3／评分 95、TV2 轻 2／54、TV4 只记到 R10 末、TV5 一套气数）。**T6 第二轮复审后另需对拍 §12.5**：TV2 的 R10 应有 `A10-FLAG-ALL`＋`A10-FLAG-PART` 两个可用行动（基线 54，`FLAG-ALL` 旁路 59）、坚守 R9 有三选一（基线走 `S-NIGHT-IGNORE`）、`A10-STORM` 成功必写 `routed=true` 且赵军 `strength=min(3,·)`。
- **T7/C**：§3 的 14 条规则是 `resolveCamp`、`resolveBattleOutcome`、`checkHardFail`、`probeOf` 的唯一依据；`probe` 用派生函数、不入存档；`depth` 只写 R6–R8；新增字段按 §9.1 的默认值落地。坚守 R9 的三行按 §3 规则 14 实现：`粮` 已含维护、不再二次维护，`guard` 下限 1，三行都不动 `engaged/depth/zone`。
- **T8/A**：行动名沿用 T3，不得新增选项；“分兵烧粮”须写成“救急不救穷”；“立即夺营”必须写明确警告“早出必被回救、轻骑重创”（S 裁决 4）；“追击到底”写成有得有失的高风险项，不能写成零风险；**`A7-CHARGE` 必须写“选它即放弃正兵固定，R9 夺营风险极高（基本必被回救）”**（R-3 文案裁决，不得写成等价取舍）；**坚守分支 R9 的“赵军夜袭粮道”三选一**须按 §1.5 写清代价——`S-NIGHT-SAVE` 是“保粮折气”、`S-NIGHT-IGNORE` 是“干耗”、`S-NIGHT-TRAP` 是“用士气换守备（且 `guard≤2` 时白付）”，不得把 `TRAP` 写成免费减守。
- **T9/A**：`zhaoConfidence` 冻结、“营备”并入 `zhaoAlert`、“接战只计一次”、`depth` 的窗口含义均为推演层口径，请标注为条件推演，不改写为史实。

## 11. S 审核结论（T4）

**T4 结论：通过。** 12 回合、36 个行动、5 条测试向量、Schema addendum 与 T2/T5 口径已对齐；G1 仍需 T6 纸面原型复跑。

1. **开放问题 1（T6 复跑四项）**：保留为 T6 的数据任务，不阻塞 G1。若 T6 发现 `A2-BRIBE` 或 `A11-PURSUE` 严格劣，按 §6 调代价，不删选项。
2. **开放问题 2（坚守分支 R11 只剩两个行动）**：接受——不为了凑 3 个放宽 `A11-PINCER` 的 `lineHeld` 条件，R11 保留 2 个可用行动。**（T6 复审 N-3 细化）**：**单个收束回合**允许 1 个行动（`!captured` 的主分支 R10 只有 `A10-STORM`）；坚守 R10 有 `S-HOLD` + `S-STORM` 两个，另行计数，仍不计入 36 个主行动；R11 的“2 个”与收束回合的“1 个”是两条不同的口径。
3. **开放问题 3（R6 早出的 zone 表现）**：接受“不改 zone”。`A6-STORM` 只在日志/箭头层表现“进营—被逐出”，不写 `camp`，不破坏 T5 不变量。若要动画，D 用临时叠层，不写 `GameState`。
4. **Schema 回填**：T2 §2.2/§10 已补 `columnMoving`、`flagCap`、`zhaoTurnedEarly`、`splitRaid`、`granaryBurned`；T5 `campStatus` 已声明读取 `flagCap`/`zhaoTurnedEarly`。C 的 T7 以 T2 为准。
5. **T8 文案义务**：`A6-STORM` 写“早出必被回救、轻骑重创”；`A8-BURN` 写“救急不救穷”；`A11-PURSUE` 写“有得有失的高风险项”，不得写成零风险。
6. **T6 复跑重点**：TV1/TV3/TV4/TV5 四条；重点记录 `A2-BRIBE` 的 `备 +1`、`columnMoving` 的 −2 折扣、`A11-PURSUE` 代价、惨胜阈值 15/30。
7. **强攻成功口径（T6 复审 N-2）**：`A10-STORM` 与 `S-STORM` 完全同口径——成功时 `captured=true`、`flag='partial'`、`flagCap='partial'`、`routed=true`、赵军 `strength=min(3,·)`。因此 R11 的 `routed` 公式必为真，**不会出现“强攻成功但 O3 `defeat`”**；但强攻成功仍只是惨胜上限（缺“诱敌”），T8 不得写成“强攻成功＝已赢”。
8. **R10 与坚守 R9 的行动集（T6 复审 N-1／R-14）**：`A10-FLAG-ALL` 去掉情报前置（`intel<2` 仍由 `escaped=true` 封顶惨胜），TV2 的 R10 恢复两个可用行动；坚守分支 R9 以“赵军夜袭粮道”替换 `S-HOLD`，提供 `S-NIGHT-SAVE`／`S-NIGHT-IGNORE`／`S-NIGHT-TRAP` 三选一，均有真实代价。

> **G1 复审（第二轮）**：S 已就 T6 报回的 G1 阻断项作出裁决，B 已按 R-1–R-8／R-13 修完 T2/T4 两文件。**本轮结论以 §12 为准**；§11 的七条仍然有效，其中第 1、2、6 条被 §12 细化（R11 进入条件、`深` 的主线落点、T6 复跑清单）。
>
> **G1 复审（第三轮，T6 纸面原型报回）**：S 已裁决 **N-1**（P0，TV2 R10 单行动）、**R-14**（P1，坚守 R9 水回合）与 **N-2／N-3**（口径）、**R-3**（文案）。B 只改本文件（T4），未动 T2/T3/T5/T6、任务看板、12 回合结构与 36 个主行动，未引入随机/假情报。**本轮结论以 §12.4–§12.6 为准**：§11 第 7、8 条为本轮新增，§11 第 2 条的“2 个行动”被细化为“收束回合可为 1 个”。

## 12. S 修复记录（G1 复审）

> 触发：T6 纸面原型（其 §10.5、§11、§12）报回 G1 阻断项。S 已就 R-1／R-2／R-3／R-4 及同批 R-5–R-8、R-13 作出裁决，B 按裁决只改 **T2**（`state-model.md`）与 **T4**（本文件）。**未动** T3、T5、T6、任务看板；未改 12 回合结构、36 个行动、剧情；未引入随机数、假情报或新行动；未改 `zhaoMain.depth` 的 0–2 范围与 R6/R7/R8 写入点。

### 12.1 逐条落实台账

| 编号 | 问题 | S 定的改法 | T2 落点 | T4 落点 | 新测试值／结论 |
|---|---|---|---|---|---|
| **R-1** | `深` 在 `lineHeld=true` 时无判定落点（E-1） | `深=2` 且 R9 夺营**成功** → 轻骑夺营损失少扣 1 档（下限 0）；`depth` 不进 `battleOutcome` 合取项 | §2.3 规则 8（写死减免）、规则 9（“主线落点只有一处”）、规则 13（单测口径）、§2.2 `depth` 行、§6.1 注、§8.1、§9.4、§13.12 | §0 规则 8、§1.2 `A8-COMMIT-NOW`／`A8-WAIT-ALL`、§1.3 `A9-FLAGTOWER`／`A9-GATE`、§2.1 末、§2.4 R9 行、§2.5、§3 规则 3b/11、§4.3、§5 TV1/TV2、§6 | **TV1：`轻` 2→3**（`guard=1` → 0 损失）、损失率 0%、评分 **91→95**；TV2：`轻` 1→2（`guard=2` → 只扣 1）、评分对拍值 46→**54**；TV3：`深=0`，减免不生效，仍 `destroyed` |
| **R-2** | `A8-WAIT-ALL` 在 `深≥1` 时被严格支配（E-2） | 先按 R-1 复跑；若 `深` 已 max 时仍劣，接受并注明，不发明新资源 | — | §1.2 `A8-WAIT-ALL` 行、§6 该行、§6 结论 | 复跑结论：**`深=1` 时不再严格劣**（1 粮换 R9 的 1 档轻骑，TV1 的 `深 1→2` 就是这条）；**残留**：`深` 已为 2（R6 佯退 + R7 后撤）时等待仍多付 1 粮，已在 §6 注明“已 max depth 时等待冗余”，不新增资源 |
| **R-3** | `A7-CHARGE` 的 −10 是否含总攻 −6 有两读；按“含”读则反支配后撤（E-3） | `气 −10` **已含总攻 −6**，不得再叠加；选反冲锋即**无条件** `lineHeld=false` | §2.3 规则 11、§1.1 `morale` 行（补“`A7-CHARGE` 的 −10 已含此项”）、§13.12 | §0 规则 10（写死“AI 不得追加”）、§1.2 `A7-CHARGE` 行、§2.4 R7 接战行与 R7 末行、§2.5、§4.2、§6 新增行 | 反冲锋：`气 −10`（不再 −16/−22 的两种读法）、赵军 −1 档、`深 −1`、`lineHeld=false`、`主 −1`、赵军 7–9 回合不减员 → **不再反支配**；TV1 仍只能走有序后撤（`−5−6`），数值不变 |
| **R-4** | 坚守分支 R11 行动集矛盾，可能无合法行动（软锁） | `!captured` 第 10 回合末锁 `camp` → 直接结局/败因归因，**不进入 R11**；`captured=true` 时 R11 只有 `A11-GAP`／`A11-PURSUE`（`lineHeld=false` → PINCER 不可用） | §2.3 规则 12、§4 R11 行、§4 坚守分支注、§5.4、§9.3 反例 3、§13.12 | §1.3 前言、§1.5 三处（S-STORM 行后的分岔、R11 段、覆盖自检）、§3 规则 6/7/13、§7 第 2 条 | **TV4**、**TV5-B** 不进入 R11（第 10 回合末收束）；**TV5-A**（`S-STORM` 成功）R11 只有 `GAP`/`PURSUE`；任何路径都不存在“R11 无合法行动” |
| **R-5** | TV4 第 11 回合粮/气记账口径不一致 | 统一为“只记到 R10 末”（`!captured` 已收束，不存在 R11） | — | §5 TV4（正文 + 记账口径句）、§5 开头记法 | TV4 定为 **`粮 16`／`气 43`（R10 末）**；旧 R11 行 `11／38` 与“按 GAP 应为 9／36”两种口径一并作废 |
| **R-6** | `S-BURN`／`S-STORM` 是否照扣 `气 −2` 未写死 | 替代 `S-HOLD` 的回合**不另扣** `气 −2`；TV5 只保留一套气数 | — | §1.5 前言 + `S-BURN` 行 + `S-STORM` 行、§5 TV5（表与“气”串） | **TV5-A**：`气` 49(R8)→47(R9)→45(R10)→43(R11 后)；**TV5-B**：47(R8)→45(R9)→39(R10)。旧“47／43”“43 vs 41 两套数”作废 |
| **R-7** | 轻骑扣到 0 时 `captured` 判定未写进 T4 §3 | 扣减后 `轻≤0` → `status='destroyed'` 且 `captured=false` | §2.1 已含（`strength=0` 或 `destroyed` → 无奇兵） | §3 规则 3b（归零判定）、§1.3 前言、§5 TV3 | **TV3 的 R9 可按表复现**：`guard=2` 扣 2 → `1−2` 钳到 0 → `destroyed`、`captured=false`、不进入 3c/3d → `failureLocked='cavalry'` |
| **R-8** | 夺营成功后 `guard`“清零”与“保留数值”两文不一 | 统一为“保留数值、显示清零并标‘已肃清’”（T5 口径） | —（T5 不改） | §3 规则 3d、§9.2 `zhaoCamp.guard` 行、§5 TV1 R9 行 | 存档 `guard` 保持夺营前档位（TV1 为 1），UI 显示“0／已肃清”；回救与复盘逻辑不再分叉 |
| **R-13** | `probe` 取值时点不一致；按“行动后”读 TV1 R5 多扣 4 气 | 写死“`probe` 取**回合开始值**” | — | §0 规则 13、§2.1（`probeOf(stateStart, action)` + 不得结算后重算）、§1.2 `A5-WEAKNESS` 行、§2.2 第 5 回合行 | **TV1 R5 `气 46` 不变**（回合开始 `轻敌 51 → tier 1 − 备 0 = 1 < 2`，不触发“演过头”）；评分仍 **95**，不会掉到 86 |

### 12.2 新基线（交 T6 对拍）

| 向量 | `battleOutcome` | 终局／收束数值 | 评分 | 与旧稿差异 |
|---|---|---|---|---|
| TV1 历史路径 | `historical` | 粮 **20**、气 **51**、`轻 3`（0 损失）、`深 2`、`guard` 存档 1／显示 0 | **95（甲）** | 轻 2→3；评分 91→95（代价控制 26→30） |
| TV2 不侦察 | `pyrrhic` | 粮 **26**、气 **46**、`轻 2` | **54（丁）**（准备 18＋代价 26＋归因 10） | 轻 1→2；评分 46→54 |
| TV3 只背水 | `defeat`（`cavalry`） | 粮 **31**（R9 后）、气 **17**（R9 轻骑被歼 −25）、`轻 0`／`destroyed` | —（失败路径只记数值） | 无（R-7 只是把已有后果写死） |
| TV4 拖延／坚守 | `defeat`（`camp`） | 粮 **16**、气 **43**（**R10 末收束，无 R11**） | — | 旧 R11 `11／38` 删除（R-4/R-5） |
| TV5-A `S-BURN`→夺营 | `pyrrhic` | 粮 **14**、气 **43**（R11 后）、`轻 2` | — | R8 气 49（不再 −2）；R10 气 45；R11 后 43 |
| TV5-B `S-NIGHT-IGNORE`→未夺营 | `defeat`（`camp`） | 粮 **13**、气 **39**（**R10 末收束，无 R11**） | — | R9 记 `S-NIGHT-IGNORE`（与旧 `S-HOLD` 同数）；R10 气不再 −2；不再有 R11 |

> **T6 复审（第三轮）后的补充**：上表六行数值**不变**（N-1 与 R-14 都不改基线路径的数字）。TV2 的 R10 现有 `A10-FLAG-ALL`＋`A10-FLAG-PART` 两个可用行动；若改选 `FLAG-ALL` → 粮 26／气 51／评分 59，仍 `pyrrhic`。TV4／TV5 的 R9 记为 `S-NIGHT-IGNORE`；改选另外两行会改变后续数字，见 §12.5。详见 §12.4。

### 12.3 修后仍需 T6 复跑（G1 复审不代替纸面复跑）

1. **TV1／TV2／TV4／TV5 四条按 §5 新基线逐回合对拍**（TV3 复现 `destroyed`）。重点：TV1 的 R8→R9 是否真的把 `轻` 保持 3、TV2 的 `轻` 是否停在 2、TV4/TV5-B 是否在 R10 末就收束。
2. **R-2 的残留**：确认“`深=2` 时等待只多付 1 粮”在实际对局里是否仍被玩家读成“没有选择”。本轮按 S 裁决**接受该冗余**，只记录不修；若 T6 判它仍是水回合，属选项级冗余，不由 T4 单方改数值解决（R-14 已在第三轮按 S 裁决修复，见 §12.4）。
3. **R-4 的新收束点**：TV4／TV5-B 不再有 R11，需确认“第 10 回合末 → 结局 → 第 12 回合败因归因”的节奏不出现空幕，且覆盖自检的“36 个行动”表述仍成立（R11 不是消失，而是该路径不进入）。
4. **R-3 的观感**：反冲锋现在是“−10 气换赵军 −1 档 + 丢掉正兵固定”，第三轮已按 S 裁决在 §6 改称“高风险／接近陷阱”并要求 T8 明写警告（不再声称它是等价取舍）；数值不动，若 T6 仍判它严格劣，按 §6 只调代价，不删选项。
5. **仍未修的项**（第三轮只批 N-1／N-2／N-3／R-14／R-3 文案）：R-9（截获/收买等价、`camp`/`route` tag 无落点）、R-10（`A1-FEINT` 净门槛 +1）、R-11（`A11-PURSUE` 弱支配）；R-12（`气<30` 从不触发）与 R-15（背水是必要条件）维持 T6 原判。它们仍是 §7 第 1 条与 T6 复核项，**不阻断本轮 G1**。
6. **评分与文案的一致性**：T2 §8.1 的校准值已改 95，T4 §5 TV1 也是 95；T6 的旧 §8.1（91）与 §8.2（46）需按本节更新。T8 需在 R8 文案里让“等到全部离营”的收益可感知（“引得越远，夺营时轻骑少折一档”），但不得写成新的胜利条件。
7. **`probeTier` 显式记录**：对拍时把 `probeTier` 写进日志，TV1 R5 应记 `1`；否则 `46 vs 42` 的气数会再次分叉（R-13 的回归风险点）。

### 12.4 T6 复审（第三轮）逐条落实台账

> 触发：T6 纸面原型（`paper-prototype.md` §10.6、§11.2、§12.3）报回 **N-1／R-14** 两项条件阻断与 **N-2／N-3** 两处口径缺口，另报 **R-3** 的 §6 表述与判定不符。S 已裁决；B 只改 **T4**（本文件），**未动** T2／T3／T5／T6、任务看板；未改 12 回合结构、36 个主行动、TV1–TV5 的核心规则；未引入随机数、假情报或新主行动。

| 编号 | 问题 | S 定的改法 | T4 落点 | 新测试值／结论 |
|---|---|---|---|---|
| **N-1** | TV2 `intel=0` 时 R10 只剩 `A10-FLAG-PART`（P0，必跑向量上的强制单行动） | `A10-FLAG-ALL` **去掉情报前置（原要求 `intel` 至少 1 档）**；理由：夺营成功本身已提供换旗所需的营内信息，`intel<2` 仍由 `escaped=true` 把结局封顶为惨胜 | §1.3 该行、§3 规则 5、§1.5 覆盖自检、§5 TV2、§6 `A10-CALL` 行 + 换旗梯度注、§11 第 8 条 | TV2 的 R10 恢复 **`A10-FLAG-ALL`＋`A10-FLAG-PART` 两个可用行动**；终局仍 `pyrrhic`。基线仍按 `FLAG-PART` 记 `粮 26／气 46／54`；若改选 `FLAG-ALL`：`粮 26／气 51／评分 59`，仍 `pyrrhic`、仍丁 |
| **R-14** | 坚守分支 R9 只有 `S-HOLD`，是水回合（P1） | R9 加唯一事件“赵军夜袭粮道”，提供 3 个行动，三行都有真实代价 | §1.5 前言＋`S-HOLD` 条件＋新增夜袭表、§2.4 AI 行、§3 规则 14、§4.2、§4.3、§5 TV4/TV5 记账注、§9.2 `guard` 行、§9.4 `reasonKey`、§10 T7/T8 | R9 三选一：`SAVE`（合计 `粮 −2／气 −3／备 +1`）、`IGNORE`（合计 `粮 −5／气 −2`，同旧 `S-HOLD`）、`TRAP`（合计 `粮 −3／气 −4／guard −1 下限 1／备 +1`）。TV4／TV5 改记 `IGNORE`，六行基线**数值不变** |
| **N-2** | `A10-STORM` 成功未写 `routed`、未减赵军档位，可能出现“强攻成功仍 O3 `defeat`” | 与 `S-STORM` 同口径：`captured=true`、`flag='partial'`、`flagCap='partial'`、`routed=true`、`strength=min(3,·)` | §1.5 R10 补充行、§3 规则 7、§4.2 强攻行、§11 第 7 条 | R11 的 `routed` 公式必为真，**不存在“强攻成功但 O3 `defeat`”**；`A10-STORM` 成功最好也只是惨胜（缺“诱敌”） |
| **N-3** | 失败/坚守收束回合行动数口径 | 写死：`!captured` 主分支 R10 允许 1 个行动（`A10-STORM`）；坚守 R10 有 `S-HOLD` + `S-STORM` 两个；均不计入 36 个主行动 | §1.5 覆盖自检（三条单行动例外）、§11 第 2 条 | 不新增行动、不改数值；36 个主行动不变 |
| **R-3（文案）** | `A7-CHARGE` 已是纯陷阱，§6 仍写“取舍” | 不改数值，改成“高风险／接近陷阱”；T8 必须警告“选它即放弃正兵固定，R9 夺营风险极高” | §6 该行、§6 结论、§10 T8 项 | 保留选项与数值；R7 仍有后撤／死守两个可行项，不阻断；T3 的 R7-C 意图不在本轮改动 |

### 12.5 第三轮后的基线（交 T6 对拍）

| 向量 | 变化 | 对拍值 |
|---|---|---|
| TV1 历史路径 | 无（`intel=2`、R10 本就三选一；R9 走主分支夺营） | `historical`，粮 20／气 51／`轻 3`／**95** |
| TV2 不侦察 | R10 可用行动由 1 → **2**（`FLAG-ALL`＋`FLAG-PART`）；基线路径不变 | `pyrrhic`，粮 26／气 46／`轻 2`／**54**；`FLAG-ALL` 旁路：粮 26／气 51／**59**，仍 `pyrrhic` |
| TV3 只背水 | 无（R9 已 `destroyed`，不进入 R10） | `defeat`（`cavalry`），粮 31／气 17（含 −25）／`轻 0` |
| TV4 拖延／坚守 | R9 记 `S-NIGHT-IGNORE`（同旧 `S-HOLD`）；R9 现另有 2 个可选行动 | `defeat`（`camp`），粮 16／气 43（R10 末） |
| TV5-A `S-BURN`→夺营 | R9 记 `S-NIGHT-IGNORE`；其余不变 | `pyrrhic`，粮 14／气 43（R11 后）／`轻 2` |
| TV5-B `S-NIGHT-IGNORE`→未夺营 | R9 记 `S-NIGHT-IGNORE`；其余不变 | `defeat`（`camp`），粮 13／气 39（R10 末） |
| 坚守分支 R9（新增观察点） | 由 1 个行动 → **3 个** | 三行数字见 §1.5；`IGNORE` 为基线等价解 |

### 12.6 仍需 T6 复跑 / 观察

1. **TV2 的 R10**：确认两个行动都真实可用，且两条都只能到 `pyrrhic`（`intel<2 → escaped=true`）；对拍 54 与 59 两个值，确认 59 仍为丁（不是丙）。
2. **坚守 R9 的三行动**：按 §1.5 逐行对拍 `粮/气/guard/备`，确认 `粮` 已含维护、不再二次扣维护；特别验证 `supplyLineSecured=true` 时三行 `粮` 都收敛到 −1（免疫断粮道的应有回报）。
3. **`S-NIGHT-TRAP` 的强弱**：它只在 `guard=3` 时是出路；`guard≤2` 时应为“白付 `粮 −3／气 −4`”的陷阱。T6 需确认它不会变成“无条件最优”，也不会被玩家读成“白拿守备”。
4. **`S-NIGHT-SAVE` 的强弱（数值观察）**：按 §1.5 的数字，它用 1 点士气换 3 点粮，在粮草是死亡时钟的坚守分支可能偏强。若 T6 判它严格优于 `IGNORE`，按 §6 只调代价（例如 `气 −3 → −4`），不删选项、不改结构。
5. **TV5-B 的第二出口**：若 R9 改选 `S-NIGHT-TRAP`（`guard 3→2`），R10 `S-STORM` 会成功、进入 R11，终局约 `粮 10／气 36`、`pyrrhic`（§5 旁路提示；含 R11 起的缺粮 `气 −3`）。T6 需确认这条路径可以被有意走出，但 `IGNORE` 基线仍是 `defeat`。
6. **N-2 的断言**：对任意 `A10-STORM` 成功用例断言 `routed=true`、`zhaoMain.strength ≤3`、R11 不落 O3 `defeat`；并补一条“强攻成功但 `sortie≠full` → 最好 `pyrrhic`”的用例。
7. **残留单行动组合**：`captured=true` 且（`flagCap='partial'` 或 `zhaoTurnedEarly`）且 `intel<1` 时，R10 仍只剩 `A10-FLAG-PART`。本轮按 S 裁决不新增行动；若 T6 判它不可接受，需 S 另裁（可选路径：给 `A10-CALL` 加一个 `intel<2` 的低档口径，或补一个不依赖情报的第三行动）。
8. **N-3 的口径回归**：`!captured` 的主分支 R10 只有 `A10-STORM` 一个；坚守 R10 有 `S-HOLD` + `S-STORM` 两个。UI/复盘不得把 1 个行动报成“缺选项”；覆盖自检的 36 个主行动表述仍成立。
9. **R-3 文案回归**：T8 若仍写“换 1 档赵军的取舍”，按 §6 与 §10 的 T8 项判文案缺陷；数值不动。

## 13. T18 平衡修复（覆盖前文冲突）

> T17 实测后 S 批准的修复；本节优先于前文旧值。

1. **S-BURN 窗口**：可用回合 `R7/R8`；条件为 `siegeBranch && 轻≥2 && guard===3`。烧一次后 `guard 3→2`，R8 不再可用，防止连烧两次。R7 坚守因此有 `S-HOLD` + `S-BURN` 两个行动（必跑 TV4/TV5 路径）。
2. **A10-FLAG-PART**：粮耗 `−1 → 0`，保留 `气 +5`、`flag=partial`。TV2 基线变为 `粮 27／气 46／评分 54`；`FLAG-ALL` 仍 `粮 26／气 51／59`。两选项资源面不同，N-4 的“同粮价、一个答案”解除。
3. **A10-STORM 可达性反转**：T17 证明 `A7-CHARGE → A8-WAIT-ALL → A9-FIRE（回救，轻 3→1 不灭）→ R10` 可达 `A10-STORM`；此前“不可达”结论作废。主分支 R9 失败通常导致轻骑归零，但不是所有路径。
4. **残留单行动**：坚守 R7 在“轻=1 且 guard=3”时仍只有 `S-HOLD`（有界枚举 94/388）；必跑 TV4/TV5 已修复。该状态是早损轻骑的失败分支边缘，接受为条件收束，不新增第 44 个行动。
5. **N-5**：`S-NIGHT-SAVE` 仍偏强，留 T17/T19 平衡观察；本轮不调，避免改代价线/评分。
