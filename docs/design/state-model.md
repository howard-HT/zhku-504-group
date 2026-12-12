# T2：状态与胜负模型

> 归属：B（规则/数值）｜审核门：G1｜波次：Wave 1
>
> 输入：[执行手册](../兵棋推演-执行手册.md) 第 1、2、4、6 节与 §12.3；[T0 MVP 范围](mvp-scope.md) §10；[T1 内容—机制矩阵](../content/content-matrix.md) §1.3、§2、§8。
>
> 本文只定**状态、阈值、结局判定、评分**。具体行动选项归 T4；地图格与部署归 T5；纸面原型归 T6；数据契约落地归 C（T7）。本文不含文案、UI、HTML/JS。

## 0. 口径与边界

1. **时间**＝`turnIndex`（1–12）硬上限；`turnsRemaining` 由它派生，不做第二倒计时（G0 裁决 4）。
2. **粮草独立**：`supply` 可在第 12 回合前归零并直接失败。
3. **赵军总攻锁定第 6 回合**：1–5 回合 `zhaoSortie` 恒为 `none`，高轻敌度只改试探规模、`zhaoAlert`、营垒守备与第 6 回合阈值（G0 裁决 3）。
4. **第 11 回合末写 `battleOutcome`；第 12 回合只写 `reportAttribution`**，且断言不得改动战斗状态（G0 裁决 1）。
5. **无随机数**：所有结算确定性、可复现、可单测。不存在“系统给出假情报”；`intel` 只表示掌握程度（T1 §8 裁决 1）。
6. 数值均为 **0–100 整数制**；增减四舍五入到整数（如 −8×0.6 记 −5）；越界即钳制（`clamp`）；每处增减必须写入事件日志。

## 1. 五个核心状态

### 1.1 状态表

| 状态 | 类型/范围 | 初始 | 消耗/下降来源 | 增益/上升来源 | 归零或越界后果 |
|---|---|---|---|---|---|
| `turnIndex` | int 1–12 | 1 | 无（只增） | 每回合结算 +1 | 第 11 回合末锁 `battleOutcome`；第 12 回合只归因；>12 一律钳制并结束，不产生额外回合 |
| `supply` | int 0–100 | 60 | 每回合维护 −2（第 1–11 回合）；机动 −2~−6；侦察/收买 −3~−7；等待 −5；夺营出动 −3；追击 −5；坚守分支被断粮道 −3/回合 | 夺赵营得粮 +8（一次性）；`supplyLineSecured` 使维护 −1 且免疫断粮道 | `<20` 进入**缺粮**（自下一回合起生效）：每回合士气 −3，且夺营/追击额外士气 −2；`=0` 立即**失败**（断粮） |
| `morale` | int 0–100 | 55 | 首次接战/主动压上 −6（不按每回合重复；`lineHeld=false` 时翻倍；`A7-CHARGE` 的 −10 已含此项，不另计）；佯败 −8；急进 −4；示弱 −5；藏旗鼓 −3；挑衅 −2；观望 −2；半背水 −1；死守 −4；夹击 −6；留缺口 −2；追击 −12；缺粮 −3/回合 | 夺营 +12；全换旗 +10；部分换旗 +5；喊话 +7；击退试探 +4 | `≤15` 立即**溃散失败**；第 11 回合 `<30` 时最高只能判**惨胜** |
| `intel` | int 0–2（0 未知／1 存疑／2 确认） | 0 | 不衰减（本版不做时效） | 每个独立来源 +1：斥候、截获、收买；`intel = min(2, 独立来源数)`；另记 `intelTags`（拒谏/营备/旗台/粮道） | 不能为负；`0` 的后果是**能力缺失**而非直接失败：无情报卡、示弱只按低档结算、换旗只能“部分”、第 6 回合判断无依据 |
| `zhaoConfidence` | int 0–100 | 40 | 据险 −8；稳步 −2；观望 −2；击退试探 −6 | 背水 +8；示弱 +12（`intel=2` 时 +17）；藏旗鼓 +6；挑衅 +9；佯攻 +5；急进 +3；半背水 +2 | `0` 后果：陈馀永不空壁 → 坚守分支 → 第 10 回合末夺营死线失败（`camp` 锁）；`100` 只保证空壁，不保证汉军能取营 |

### 1.2 口径说明

- **`intel` 的“存疑”不是假情报**：单一来源未交叉证实，内容为真但可能不完整；`2` 要求**两个独立来源**（或“截获原文＋任一来源”），代价是至少两个回合的行动机会。
- **`zhaoConfidence` 在第 6 回合门槛判定后冻结**，之后只作复盘字段；后续赵军行为由 `zhaoSortie`、`zhaoMain.engaged`、`zhaoCamp` 驱动，避免“一个数字解释一切”。
- **背水的数值实现只有三条**（T1 §8 裁决 4）：① `noRetreat=true`，取消后退/撤退选项；② 第 6 回合门槛 +8（诱敌，推断层）；③ **士气损失 ×0.6**（“不崩”，不是加成）。另加一条反向代价：背水状态下轻骑被歼 → 士气一次性 −25（死地成真死）。背水不出现在任何胜利条件的合取项里。
- **`turnIndex` 不因侦察/等待而额外扣减**：侦察/等待的代价是“本回合不能做别的”＋粮草/士气，符合 G0 裁决 4。

## 2. 单位与位置状态

### 2.1 四个单位

| 单位 | 字段（初值） | 变化 | 归零后果 |
|---|---|---|---|
| 汉军主力 | `hanMain.zone`（井陉道外）；`strength` 3（0–3 档）；`formation` null；`noRetreat` false；`engaged` false；`lineHeld` false | 第 3 回合入井陉道；第 4 回合锁阵型；第 7 回合接战 | `strength=0` 或 `lineHeld=false` 且第 7 回合后再受重击 → 溃散失败 |
| 汉军轻骑 | `hanCavalry.zone`（山后）；`strength` 3（0–3 档）；`hidden` true；`committed` false；`status` intact | 第 8 回合为窗口；第 6 回合起可提前投入，早出必被回救（§2.3 规则 1）；夺营按守军档位扣减，`深=2` 且夺营成功再少扣 1 档（规则 8） | `strength=0` 或 `status=destroyed` → 无奇兵，夺营不可能，判定为失败锁定 `cavalry` |
| 赵军主力 | `zhaoMain.zone`（赵营）；`strength` 6；`depth` 0（0–2，离营深度）；`committed` false；`engaged` false；`routed` false；`escaped` false | 第 6 回合按 `zhaoSortie` 出营；R6/R7/R8 按行动改 `depth`；第 11 回合判溃散/逃逸 | `routed=true` 是胜利的必要条件；`escaped=true` 直接压到惨胜 |
| 赵军营垒守军 | `zhaoCamp.guard` 3（0–3 档）；`captured` false；`retaken` false；`flag` none | 第 6 回合按空壁档位减员；第 9 回合夺营；第 10 回合换旗 | `captured=true` 才叫“夺营”；`guard` 不判存亡，只决定夺营代价与失败风险（§2.3 规则 8） |

### 2.2 关键布尔/枚举状态

| 字段 | 取值 | 说明 |
|---|---|---|
| `zhaoSortie` | `null`／`none`／`partial`／`full` | 第 6 回合门槛结果；`none`＝坚守（失败分支），`partial`＝留 1/3 守军，`full`＝空壁 |
| `zhaoMain.depth` | 0／1／2 | 赵军离营深度：0 近壁、1 中段、2 临水；R6/R7/R8 设定，用于第 8–9 回合回援判定；`深=2` 且 R9 夺营成功 → 轻骑损失 −1 档（§2.3 规则 8） |
| `zhaoCamp.captured` | bool | 汉军控制营垒节点（旗台/营门） |
| `zhaoCamp.retaken` | bool | 赵军回救夺回；一旦为 true，`captured` 复位为 false |
| `zhaoCamp.flag` | `none`／`partial`／`full` | 换旗范围；“full”＝赤帜遍营，赵军判定后方已失 |
| `supplyLineSecured` | bool | 分兵护粮；维护 −1、免疫断粮道；代价是主力/轻骑各 −1 档 |
| `hanShowedWeakness` | bool | 第 5 回合示弱成立（未被识破） |
| `hanHiddenBanner` | bool | 藏起旗鼓；士气 −3，门槛 +4 |
| `zhaoAlert` | 0–2 | 赵军戒备；每级在门槛上 −4 |
| `arriveEarly` | bool | 轻装急进；与 `formation≠null` 一起构成“节奏”评分项 |
| `siegeBranch` | bool | 第 6 回合 `sortie=none`，进入坚守/消耗分支 |
| `failureLocked` | `null`／`supply`／`rout`／`cavalry`／`camp`／`siege` | 硬失败原因；非空即结局已定 |
| `battleOutcome` | `null`／`historical`／`pyrrhic`／`defeat` | 只在第 11 回合末或硬失败时写入一次 |
| `reportAttribution` | `null`／`backwater`／`cavalry`／`foresight` | 只在第 12 回合写入一次 |
| `earlyEnd` | bool | 提前终局（未走满 12 回合） |
| `columnMoving` | bool | A1-MARCH 置 true，使 R3 三个选项各减 2 粮；R3 结算后复位 false |
| `flagCap` | `'none'`／`'partial'` | 换旗上限；`none`＝不封顶，`partial`＝只能部分换旗（营门/放火/强攻成功写入） |
| `zhaoTurnedEarly` | bool | 赵军提前回望：R10 全换旗/喊话不可用；R9 夺营成功后追加 `气 −4` |
| `splitRaid` | bool | 分兵烧粮：R9 夺营得粮 `+8 → +2` |
| `granaryBurned` | bool | 营内纵火：R9 夺营得粮 `→ 0`，优先于 `splitRaid` |

### 2.3 空壁、回救与换旗的耦合规则

1. **早出不成立**：若夺营发生在 `zhaoMain.engaged=false`（第 6–7 回合）→ 赵军分兵回救，`retaken=true`，`captured` 复位，轻骑 −2 档。
2. **窗口成立**：`zhaoMain.engaged=true` 且 `hanMain.lineHeld=true` 时夺营 → 赵军无法回救（回救即被前后夹击），置 `zhaoMain.cutOff=true`。
3. **攻心成立**：`captured=true` 且 `flag=full` 且 `intel≥1` → 第 11 回合赵军判溃散；`flag=partial` 或 `intel=0` 只能使部分赵军溃散，主力可逃（`escaped=true`）。
4. **换旗不能替代夺营**：`flag` 只有在 `captured=true` 时才可非 `none`。
5. **正兵固定**（第 7 回合末判定）：`lineHeld = morale ≥ 25 且 [formation=='背水'，或 formation=='据险' 且 intel≥1，或 formation=='半背水' 且 intel==2]`。`lineHeld=true` 时赵军每回合 −1 档；`false` 时汉军主力 −1 档、接战士气损失翻倍、赵军不减员。
6. **赵军减员**：第 7–9 回合按第 5 条结算；第 9 回合夺营成功再 −1 档。因此 `full` 空壁的历史路径末段约为 `strength 6→2`。
7. **溃散与逃逸**：`routed = captured && flag!='none' && zhaoMain.strength ≤ 3`；`escaped = (flag!='full') || (intel<2) || 第 11 回合选“留缺口”`。第 11 回合选“追击”时，若 `zhaoMain.strength ≥ 3` 判为穷寇死战 → `routed=false`（反噬失败）。
8. **夺营代价**：`guard=1` → 轻骑 −1 档；`guard=2` → −2 档；`guard=3` → −2 档且要求 `strength=3`，否则 `captured=false`。**深度减免（G1 复审 R-1）**：若 `zhaoMain.depth==2` 且本次 R9 夺营判定成功，上述轻骑损失再减 1 档（下限 0；故 `guard=1` → 0 损失、`guard=2` → 只 −1 档）。减免属“引得更远、回援不及”的收益，不是新的胜利条件；`深=2` 时规则 2 的回救本就不会触发，两者不叠加计算。
9. **离营深度 `zhaoMain.depth`**：R6 佯退 `+1`、R7 有序后撤 `+1`／死守 `+0`／反冲锋 `−1`、R8 等全部离营 `+1`（下限 0，上限 2）。第 8–9 回合，`depth` 越高，赵军回援越慢、夺营窗口越好；**`depth` 的主线落点只有一处**：`深=2` 且 R9 夺营成功 → 轻骑损失 −1 档（规则 8）。具体加减由 T4 行动表实现，T2 只锁字段与方向。
10. **夺营前提**：`captured=true` 只能发生在“赵军主力已 `engaged`（空营）”或“强攻前已被 T4 置为 `routed`／`escaped`”两种情形；赵军主力仍在 `camp` 且未溃时，夺营判定直接失败，避免“两千骑占住六档主力”的空间矛盾。
11. **接战 −6 只计一次（G1 复审 R-3）**：`气 −6` 只出现在两处——第 7 回合赵军总攻（`lineHeld=false` 时翻倍为 −12）与第 11 回合 `A11-PINCER` 的主动压上。`A7-CHARGE` 的 `气 −10` **已含**第 7 回合总攻 −6（含其翻倍口径），任何情况下都不得再叠加一次；且**选择反冲锋即无条件 `lineHeld=false`**（放弃“以正合”），不再按“结算后 `气` 高低”判。R8–R10（等待、夺营、换旗、攻心）一律不扣接战 −6。
12. **R11 的进入条件（G1 复审 R-4）**：只有 `captured=true` 才进入第 11 回合。`captured=false` 时第 10 回合末已锁 `failureLocked='camp'`，立即写 `battleOutcome=defeat` 并直接进入第 12 回合败因归因，**不进入 R11**——因此不存在“R11 无合法行动”的软锁。进入 R11 后行动集由 `lineHeld` 决定：`lineHeld=true` 有夹击／留缺口／追击三项，`lineHeld=false` 只有留缺口／追击两项（坚守分支的 `S-STORM` 成功也属后者）。
13. **`depth` 不进结局判定**：`zhaoMain.depth` 的任何取值都不出现在 §6.1 O1–O6 的任何条件行里；`深=2` 的收益只能经“轻骑损失档 → `cavalryLossRate` → 代价线”间接体现，属代价项而非合取项。单测：令其余条件全齐、仅把 `深` 从 2 改 0，`battleOutcome` 不得由 `historical` 翻成 `defeat`（最多因轻骑损失 ≥50% 触发代价线而降为 `pyrrhic`）。

## 3. 回合流程与因果链

### 3.1 每回合固定五步（顺序不可换，保证可复现）

1. **展示**：按 `turnIndex` 读取本回合钩子（文本归 A/T8）。
2. **决策**：玩家选一个行动（T4 定选项；T2 只保证每个行动映射到 §1、§2 的状态增减）。
3. **行动结算**：立即写入状态增减与事件日志。
4. **回合门**：第 6 回合门槛、第 10 回合夺营死线、第 11 回合 `battleOutcome`；其余回合跳过。
5. **维护与检查**：`supply −2`（或 −1）；再依次检查缺粮、溃散、硬失败；最后 `turnIndex +1`。

> 判定口径：第 6 回合门槛、`lineHeld`、`captured` 等**行动/回合门**用行动结算后、维护前的值；`supply`／`morale` 的硬失败在维护后检查（维护可能把资源推到 0/15 以下）。校准表（§9）同时给出维护前后两个值，关键量在两种口径下都不翻转。

### 3.2 五条因果链（T4/T5 按此接线）

- **认知链**：侦察/截获/收买 → `intel` 与 `intelTags` → 第 5 回合示弱档位（+12/+17）＋第 10 回合换旗范围 → 第 11 回合溃散效果。
- **时间链**：`turnIndex` → 每回合 −2 粮 → 缺粮 → 士气 −3/回合 → 溃散；时间不单独扣，但“等”一定花钱。
- **造势链**：背水/示弱/藏旗鼓/挑衅 → `zhaoConfidence` → 第 6 回合 `zhaoSortie` → 营垒守军档位 → 夺营难度。
- **奇兵链**：`hanCavalry` 投入时点 → 与 `zhaoMain.engaged` 的先后 → 夺营/被回救 → `captured` → 换旗 → 赵军溃散。
- **边界链**：任一硬失败 → `failureLocked` → `battleOutcome=defeat`；赢但条件不齐/代价过高 → `pyrrhic`。

## 4. 第 1–12 回合状态骨架

> 只写“进入条件／状态变化／离开条件”，**不写行动选项**（T4 负责）。数值为基准值，T4 可在 §9.1 区间内调参并重跑 §9.4。

| 回合 | 进入条件 | 主要状态变化 | 离开条件 |
|---|---|---|---|
| 1 | `turnIndex=1`，全初始值 | `supply −2−本回合代价`；`intel` 可能 0→1；`zhaoConfidence ±5`；`zhaoAlert` 可能 +1 | `turnIndex=2`；`supply>0` |
| 2 | `intel∈{0,1}`，未接战 | `intel` 至多到 2；写入 `intelTags`（拒谏/营备）；`supply −2−代价` | `turnIndex=3` |
| 3 | 汉军仍在井陉道外 | `hanMain.zone→井陉道`；`arriveEarly` 落定；急进额外 `morale −4`；`zhaoConfidence ±3`；`supply −2−代价` | `turnIndex=4` |
| 4 | 汉军抵背水岸 | `formation` 锁定；背水→`noRetreat=true`、`zhaoConfidence +8`；据险→`−8`；半背水→`+2`、`morale −1`；`supply −2` | `turnIndex=5` |
| 5 | `formation≠null` | 落 `hanShowedWeakness`／`hanHiddenBanner`／`zhaoAlert`；`zhaoConfidence +6~+17`；`morale −2~−5`；`supply −2` | `turnIndex=6` |
| 6 | `turnIndex=6`（`zhaoConfidence` 最后一次变化） | 门槛判定 → `zhaoSortie`；`zhaoCamp.guard` 3→1/2/3；`zhaoMain.committed`；`supply −2−代价` | `turnIndex=7`；若 `sortie=none` → `siegeBranch=true` |
| 7 | `sortie∈{full,partial}`，`morale>15`，`supply>0` | `zhaoMain.engaged`、`hanMain.engaged`；总攻 `morale −6`；佯败 `−8`（背水 ×0.6）；`hanMain.lineHeld` 判定；`supply −2` | `turnIndex=8`；`lineHeld=false` → 第 9 回合起伤亡/损失翻倍 |
| 8 | 未溃散，轻骑 `status≠destroyed` | `hanCavalry.committed` 落定；按投入时点扣 `strength`；`supply −2−代价` | `turnIndex=9` |
| 9 | 轻骑已投入且未歼 | 夺营判定 → `captured`／`retaken`；成功则 `supply +8`、`morale +12`；`supply −2` | `turnIndex=10` |
| 10 | `captured` 或仍可强攻一次 | `flag` 落定（full/partial/none）；`morale +5~+10`；`supply −2` | `turnIndex=11`；若 `!captured` → `failureLocked='camp'` |
| 11 | `supply>0`，`morale>15`，`captured` | 决战：`zhaoMain.routed`／`escaped` 落定；按选择扣 `morale`／`supply` | **末刻写 `battleOutcome`**；`turnIndex=12`。**`!captured` 时不进入本回合**：第 10 回合末已锁 `camp` 并写好 `defeat`，直接转第 12 回合败因归因（§2.3 规则 12） |
| 12 | `battleOutcome≠null` | 仅写 `reportAttribution` 与评分；**断言：其他字段一律不变** | 结局页；`earlyEnd` 可为 true |

**坚守分支（第 7–11 回合替代行）**：`siegeBranch=true` 期间无接战，`supply −2` 维护＋赵军断粮道 `−3`（`supplyLineSecured` 免疫）＝ −5/回合；`morale −2/回合`，缺粮后追加 −3。唯一出口是第 10 回合内以**主力**强攻（`guard≤2` 且 `主≥2`，成功仅得惨胜）；否则第 10 回合末锁 `failureLocked='camp'` 并**立即**写 `battleOutcome=defeat`，不进入 R11（§2.3 规则 12）。

## 5. 第 6 回合：赵军空壁的阈值门

### 5.1 公式

```
gateScore = zhaoConfidence
          + (hanShowedWeakness ? +6 : 0)
          + (hanHiddenBanner   ? +4 : 0)
          + (supply < 15       ? +5 : 0)      // 陈馀判汉军粮尽，愈发轻敌
          − zhaoAlert * 4
          − (hanMain.formation == '据险' ? 6 : 0)
```

- `supply<15` 的 +5 是**陷阱项**：它抬高空壁概率，但汉军同时失去进攻能力（§6 的代价线），不能用来“刷诱敌”。
- `据险` 扣 6 与第 4 回合的 −8 是两个独立效果：前者是“赵军不愿攻坚”，后者是“赵军不把汉军放在眼里”。

### 5.2 三档与后果

| `gateScore` | `zhaoSortie` | 赵军营垒 | 赵军主力 | 第 11 回合上限 |
|---|---|---|---|---|
| ≥70 | `full` | `guard` 3→1 | 6/6 出营 | 可到历史性胜利 |
| 55–69 | `partial` | `guard` 3→2 | 4/6 出营 | 封顶惨胜 |
| <55 | `none` | `guard` 3 | 不出营 | 失败（坚守分支） |

### 5.3 判定表（可直接实现）

| 编号 | 条件（自上而下短路） | 结果 |
|---|---|---|
| G1 | `turnIndex<6` | `zhaoSortie='none'`，`zhaoConfidence` 只影响试探规模/`zhaoAlert`/`guard` |
| G2 | `gateScore≥70` | `full` |
| G3 | `55≤gateScore<70` | `partial` |
| G4 | `gateScore<55` | `none`，`siegeBranch=true` |

> 门槛只改出营比例与营垒守军，不改 `zhaoMain.strength`；`zhaoMain.strength` 只由接战与夺营扣减（§2.3 规则 6）。

### 5.4 未达阈值：坚守/消耗失败分支

- 陈馀选择深沟高垒；赵军不出营 → 汉军无“空营”可夺，`captured` 只能在强攻下成立，且 `guard=3`。
- 赵军每回合袭扰粮道 −3（`supplyLineSecured` 免疫），汉军士气 −2/回合，缺粮后追加 −3。
- 第 10 回合末仍未夺营 → `failureLocked='camp'`，并**立即**写 `battleOutcome=defeat`（不进入 R11，直接转第 12 回合败因归因；§2.3 规则 12）。
- 该分支**不提供**历史性胜利：`sortie≠full` 已使“空营”条件不成立（§6.1）。

## 6. 第 11 回合末：`battleOutcome`

### 6.1 判定表

| 序 | 条件（短路） | `battleOutcome` |
|---|---|---|
| O1 | `failureLocked≠null`（断粮/溃散/奇兵被歼/第 10 回合未夺营） | `defeat` |
| O2 | `!zhaoCamp.captured` | `defeat` |
| O3 | `!zhaoMain.routed` | `defeat` |
| O4 | 四条件全齐 **且** 无代价触发 | `historical` |
| O5 | 四条件全齐 **但** 有代价触发 | `pyrrhic` |
| O6 | 四条件不齐，但 `zhaoMain.routed` | `pyrrhic` |

> O1–O6 已穷尽（`routed` 在 O3 已判为真），无第七行；实现时在末尾留一个“不可达”断言分支。

- **四条件**：`intel==2`（情报）；`zhaoSortie=='full'`（诱敌）；`hanCavalry.committed && strength≥1 && captured`（奇兵）；`captured && flag=='full'`（空营）。
- **代价触发**：`supply<15` 或 `morale<30` 或 `zhaoMain.escaped` 或轻骑损失 ≥50%。
- **轻骑损失率**：`cavalryLossRate = (3 − hanCavalry.strength) / 3`；`status='destroyed'` 记 1.0。
- **背水不出现**在任何一行条件中；`noRetreat=true` 对判定零贡献。
- **`zhaoMain.depth` 也不出现**在任何一行条件中（§2.3 规则 13）：`深=2` 只改写 R9 的轻骑损失档，再经 `cavalryLossRate` 影响“代价触发”，属代价项。因此“引得更远”不能单独把 `pyrrhic` 抬成 `historical`，也不能把夺营失败改判为成功。

### 6.2 伪代码

```
resolveBattleOutcome(state):
    if state.failureLocked != null:            return 'defeat'
    if not state.zhaoCamp.captured:            return 'defeat'
    if not state.zhaoMain.routed:              return 'defeat'

    four = [
        state.intel == 2,
        state.zhaoSortie == 'full',
        state.hanCavalry.committed and state.hanCavalry.strength >= 1
            and state.zhaoCamp.captured,
        state.zhaoCamp.captured and state.zhaoCamp.flag == 'full'
    ]
    costHit = (state.supply < 15) or (state.morale < 30)
           or state.zhaoMain.escaped or (cavalryLossRate(state) >= 0.5)

    if all(four) and not costHit:  return 'historical'
    if all(four) and costHit:      return 'pyrrhic'
    return 'pyrrhic'               // O6：已 routed 且四条件不齐
```

```
checkHardFail(state):                        // 每回合第 5 步调用
    if state.supply <= 0:                       return 'supply'
    if state.morale <= 15:                      return 'rout'
    if state.hanCavalry.status == 'destroyed':  return 'cavalry'
    // 第 10 回合末判定：此时维护已执行，turnIndex 已推进到 11
    if state.turnIndex > 10
       and not state.zhaoCamp.captured:         return 'camp'
    return null
```

### 6.3 三种结局的判定路径

| 结局 | 必经路径 | 典型缺失条件 |
|---|---|---|
| 历史性胜利 | 情报 2 → 第 5 回合示弱（+17）→ `full` 空壁 → 第 7 回合正兵固定 → 第 8 回合奇兵待机 → 第 9 回合夺营 → 第 10 回合全换旗 → 第 11 回合夹击（`routed` 且 `!escaped`）→ 无代价触发 | 无（四条件全齐） |
| 惨胜 | 上述链条中任一条缺失或代价过高：`partial` 空壁、`flag=partial`、`intel<2`、`escaped=true`、`supply<15`、`morale<30`、轻骑损失 ≥50% | 情报/诱敌/空营/代价 |
| 失败 | `O1`–`O3` 任一：断粮、溃散、奇兵被歼、第 10 回合未夺营、赵军未溃（含坚守分支） | 奇兵与空营全缺 |

### 6.4 背水的硬约束（防“背水自动胜利”）

1. **判定隔离**：`noRetreat` 只出现在 `zhaoConfidence` 的 +8 与士气损失 ×0.6 中，不进入 §6.1 任何一行。
2. **单测用例**：令 `noRetreat=true`，其余条件全 false → 必须得到 `defeat`；令 `noRetreat=false` 但四条件全齐 → 必须得到 `historical`。
3. **反向用例**：背水 + 轻骑被歼 → 士气 −25 断崖 → 若 `morale≤15` 立即 `defeat`，证明“死地会成真死”。
4. **文案拦截**：任何“背水＝胜利”的表述在 T8/T16 视为硬伤（T1 §5 反模式）。

## 7. 第 12 回合：`reportAttribution`

- 枚举：`backwater`（背水之勇）／`cavalry`（奇兵之巧）／`foresight`（先知与条件）；只写一次，`battleOutcome` 前后不变。
- 归因与日志矛盾时，展示“你的选择不支持这个结论”（文案归 A），并压低归因分（§8），**不改胜负**。
- 提前终局（`earlyEnd=true`）也允许进入归因步骤：仅做复盘卡，结算页标注“未走满 12 回合”。

## 8. 评分（只用于复盘，不改变胜负）

### 8.1 三维度

| 维度 | 满分 | 计分 |
|---|---|---|
| 条件准备 | 40 | 情报 2→16／1→8／0→0；`full`→12／`partial`→6／`none`→0；轻骑 `strength≥2`→8／`1`→4；`arriveEarly && formation≠null`→4 |
| 代价控制 | 35 | `supply≥25`→15／15–24→10／<15→4；`morale≥50`→12／30–49→7／<30→2；轻骑损失 <25%→8／25–50%→4／≥50%→0 |
| 归因正确 | 25 | `foresight` 且四条件全齐→25；`foresight` 但条件不齐→10；`cavalry` 且轻骑 `strength≥2`→18／否则 12；`backwater`→4 |

- 合计 100：≥90 甲、75–89 乙、60–74 丙、<60 丁。
- **顺序保证**：先 `resolveBattleOutcome`（纯布尔），再 `scoreRun`（只读）。评分函数签名不接收写权限，单测断言“调用评分后 `battleOutcome` 不变”。
- 历史路径校准：条件准备 40＋代价控制 30＋归因 25＝**95（甲）**（含 G1 复审 R-1：`深=2` 使 R9 轻骑 0 损失，轻骑损失项由 4 分升到 8 分；详见 T4 §12）。

## 9. 平衡约束与反例

### 9.1 成本表（T4 可在区间内调参）

| 类别 | `supply` | `morale` | `zhaoConfidence` | 其他 |
|---|---|---|---|---|
| 斥候 | −4 | 0 | 0 | `intel` 来源 +1 |
| 截获 | −3 | 0 | 0 | 来源 +1；tag 拒谏 |
| 收买 | −7 | 0 | 0 | 来源 +1；tag 营备 |
| 佯攻试探 | −5 | −2 | +5 | `zhaoAlert` +1 |
| 急进／稳步／分兵 | −6／−2／−4 | −4／0／−2 | +3／−2／0 | 早到／—／`supplyLineSecured`、主力与轻骑各 −1 档 |
| 背水／据险／半背水 | 0／0／−1 | 0／0／−1 | +8／−8／+2 | `noRetreat`／可退／— |
| 示弱／藏旗鼓／挑衅 | 0／0／−2 | −5／−3／−2 | +12（情报 2 时 +17）／+6／+9 | 弱点/藏旗/戒备 +1 |
| 观望（等待） | −5 | −2 | −2 | `zhaoAlert` +1；挤占本回合唯一行动 |
| 轻骑早出／窗口出动 | −3 | 0 | — | 早出被回救，损失 2 档 |
| 夺营 | −3 | +12 | — | 得粮 +8；按 `guard` 扣轻骑 |
| 换旗（全/部分/喊话） | −1／−1／0 | +10／+5／+7 | — | 喊话需 `intel≥2` |
| 夹击／留缺口／追击 | −3／−2／−5 | −6／−2／−12 | — | 追击可能逼赵军死战 |

### 9.2 支配策略检查

| 策略 | 结果 | 为什么不是支配 |
|---|---|---|
| 全程侦察＋稳步＋据险（龟缩、不示弱） | 失败 | 门槛 40−2−8−6＝24 → 坚守 → 被拖垮；安全但无窗口 |
| 历史路径（斥候→截获→急进→背水→示弱→待→佯败→待→夺营→全换旗→夹击） | 历史性胜利 | 需要 11 个回合全部踩对，容错 0 |
| 只背水（不侦察、不奇兵、硬拼） | 失败 | 无夺营，第 10 回合死线；士气 26 濒临溃散 |
| 全程拖延观望 | 失败 | 第 11 回合粮 6、士气 31，赵军未溃 |
| 不侦察但其他照做 | 惨胜（上限） | 门槛 69 → `partial`，情报/诱敌/空营三项不齐 |
| 急攻＋挑衅（无情报） | 失败或惨胜 | 早出被回救，轻骑被歼 → `cavalry` 锁定 |
| 分兵护粮＋据险 | 失败 | 粮草充裕但门槛不足，只能强攻 `guard=3` |

**结论**：没有任何“单一策略”能稳定拿到历史性胜利；每个极端都至少缺一条 §6.1 的条件。历史路径本身要求 11 次连续正确决策，属于“窄门”而非“支配”。

### 9.3 三条反例路径（数值走查，非行动表）

**反例 1：不侦察（直接进军→不查→急进→背水→示弱→待→接战→出击→夺营→部分换旗→留缺口）**
`supply` 60→58→56→48→46→44→42→40→35→38→35→31（第 9 回合夺营 +8、出动 −3）；`morale` 终局 55（第 5 回合 46 最低）；`zhaoConfidence` 40→43→51→63；门槛 63+6＝**69 → `partial`**（差 1 分）。守军 2 档使夺营损失 2 档（按 §2.3 规则 8：若此前已把 `深` 引到 2，减为 1 档、损失率 33%；按 `深≤1` 记 2 档、损失率 67% 并触发代价线——**两种口径都判惨胜**），`intel=0` 只能部分换旗 → 四条件缺“情报＋诱敌＋空营” → **惨胜**（最好情况）；若改为第 6 回合早出则被回救，`cavalry` 锁定 → **失败**。

**反例 2：只背水（直接进军→不查→稳步→背水→藏旗鼓→待→死守×4→硬拼）**
`zhaoConfidence` 40→38→46→52，门槛 52+4＝**56 → `partial`**；轻骑始终未投入，第 9–10 回合无 `captured` → 第 10 回合末 `failureLocked='camp'` → **失败**。`morale` 一路 55→26，即使不锁定也濒临 `≤15` 溃散。这条路径证明“背水只提供不崩，不提供胜利”。

**反例 3：拖延（观望→观望→稳步→据险→观望→坚守…）**
`zhaoConfidence` 40→38→36→34→26→24，门槛 24−8（戒备）−6（据险）＝**10 → `none`**；进入坚守分支后 `supply` 33→31→26→21→16→11→6，缺粮触发士气链，第 10 回合末 `captured=false` → `failureLocked='camp'` → **失败**（§2.3 规则 12：不进入 R11，直接转败因归因）。等待的代价是每回合 −5 粮＋戒备升级，不是免费。

### 9.4 历史路径校准（判定用值）

| 回合 | supply | morale | zhaoConfidence | 关键落地 |
|---|---|---|---|---|
| 1 | 54 | 55 | 40 | 斥候，`intel=1` |
| 2 | 49 | 55 | 40 | 截获，`intel=2`、tag 拒谏 |
| 3 | 41 | 51 | 43 | 急进，`arriveEarly` |
| 4 | 39 | 51 | 51 | 背水，`noRetreat` |
| 5 | 37 | 46 | 68 | 示弱（+17），`weakness` |
| 6 | 32 | 46 | 68 | 门槛 74→`full`，`guard=1` |
| 7 | 30 | 35 | 冻结 | 佯败（−8×0.6≈−5）＋总攻 −6，`lineHeld` |
| 8 | 25 | 35 | — | 等全部离营，`深=2`，轻骑 −0 |
| 9 | 28 | 47 | — | 夺营〔+8 粮／+12 士气〕，`guard=1` 本应 −1 档、`深=2` 减免后**轻骑 −0**，`captured` |
| 10 | 25 | 57 | — | 全换旗，`flag=full` |
| 11 | 20 | 51 | — | 夹击：`routed`、`!escaped` → **历史性胜利** |

判定值：`supply=22`（维护前）／`20`（维护后），均 ≥15；`morale=51`，均 ≥30；两种口径结论一致。

## 10. 数据 schema 建议（供 C 的 T7）

```
GameState
  version            int      = 1
  turnIndex          int      = 1      范围 1..12
  phase              string   = 'brief'    'brief'|'decision'|'resolve'|'attribution'|'ended'
  supply             int      = 60     0..100
  morale             int      = 55     0..100
  intel              int      = 0      0|1|2
  intelSources       string[] = []     'scout'|'intercept'|'bribe'
  intelTags          string[] = []     'reject'|'camp'|'flag'|'route'
  zhaoConfidence     int      = 40     0..100（第 6 回合后冻结）
  zhaoAlert          int      = 0      0..2
  zhaoSortie         string?  = null   null|'none'|'partial'|'full'
  gateScore          int?     = null
  hanMain            { zone:string, strength:int=3, formation:string?=null,
                       noRetreat:bool=false, engaged:bool=false, lineHeld:bool=false }
  hanCavalry         { zone:string='hills', strength:int=3, hidden:bool=true,
                       committed:bool=false, status:string='intact' }   'intact'|'spent'|'destroyed'
  zhaoMain           { zone:string='camp', strength:int=6, depth:int=0, committed:bool=false,
                       engaged:bool=false, routed:bool=false, escaped:bool=false,
                       cutOff:bool=false }
  zhaoCamp           { guard:int=3, captured:bool=false, retaken:bool=false,
                       flag:string='none' }   'none'|'partial'|'full'
  supplyLineSecured  bool     = false
  hanShowedWeakness  bool     = false
  hanHiddenBanner    bool     = false
  arriveEarly        bool     = false
  siegeBranch        bool     = false
  failureLocked      string?  = null   null|'supply'|'rout'|'cavalry'|'camp'|'siege'
  battleOutcome      string?  = null   null|'historical'|'pyrrhic'|'defeat'
  reportAttribution  string?  = null   null|'backwater'|'cavalry'|'foresight'
  earlyEnd           bool     = false
  columnMoving       bool     = false  // R3 结算后复位
  flagCap            string   = 'none' // 'none'|'partial'
  zhaoTurnedEarly    bool     = false
  splitRaid          bool     = false
  granaryBurned      bool     = false
  score              { prepare:int=0, cost:int=0, attribution:int=0,
                       total:int=0, grade:string='' } | null = null
  log                Event[]  = []     每条含 turnIndex、phase、字段、旧值、新值、原因键
```

约束（须在单测中体现）：

1. `battleOutcome` 只允许在 `resolveTurn11` 或 `checkHardFail` 中被写入一次；重复写入抛错。
2. `turnIndex==12` 时，仅 `reportAttribution`、`score`、`log` 可变；其余字段写入抛错。
3. 所有写入必须带 `reasonKey`（供复盘检索），禁止无来源的数值变动。
4. `clamp` 统一在写入层完成：`supply`/`morale`/`zhaoConfidence` ∈ [0,100]，`strength` ∈ [0,3]（赵军主力 [0,6]）。

## 11. 开放问题（已裁决，见 §13）

1. **`partial`（半空壁）是否为第三档**：G0 裁决 3 只说“过阈值才总攻”。本文设三档以便让“差一点”有可解释后果；若 S 要求二值，`partial` 并入 `none`，代价是“不侦察最乐观也必胜不了”的教学点消失。
2. **提前终局是否仍允许归因**：本文默认允许（仅复盘卡，不改胜负）。若 S 要求失败即结束，`earlyEnd=true` 时归因分记 0。
3. **惨胜阈值（`supply<15`、`morale<30`）需 G1 纸面原型复核**：若 T4 把行动成本整体上/下移 20%，§9.4 需重跑，阈值可能调整为 12/28 或 18/32。
4. **情报是否做时效衰减**：本文默认不衰减（确定性、可复现）。若要“情报过期”，需新增 `intelAcquiredTurn` 字段并重做 §5 门槛。
5. **第 8 回合“分兵烧粮”是否保留**：§9.1 现未列该行；若 T4 保留，按 `supply +6／轻骑 −1 档` 计入，其余模型不动。
6. **评分是否进主界面**：本文默认只进复盘页。若 D 要在资源条旁显示分数，需先确认“分数不参与判定”的视觉表达，避免玩家误当胜利条件。

## 12. 交接

- **T4**：按 §1.1 的来源表给每个选项挂增减；按 §3.1 固定五步；第 6 回合调 §5.1 公式；第 9–11 回合接 §2.3 耦合规则；调参后必须重跑 §9.3/§9.4 三条反例与历史路径。
- **T5**：按 §2.1 的单位档位设初始部署；地图必须让“赵营守军 3 档→1 档”在视觉上可读，即 `full` 空壁后营垒只剩 1 档守军。
- **C（T7）**：直接采用 §10 的字段/类型/默认值；把 §6.2、§5.1 落成纯函数并补 §6.4 的四个单测。
- **T6**：纸面原型至少要能走通 §9.4 历史路径与 §9.3 三条反例，并记录每回合的 supply/morale/conf 三数。
- **T8**：不得出现“背水＝胜利”的表述；归因矛盾提示用 §7 的口径。

## 13. S 审核与裁决（T2）

**T2 结论：通过（含一处必须修正的判定时点）。** 可进入 T4/T5；T6 纸面原型必须复跑数值。

1. **`partial` 第三档保留。** 三档（full/partial/none）能承载“差一点”的教学效果；不并入 `none`。T4 的 AI 与 T3 的 R6 响应按三档实现。
2. **提前终局允许归因。** 断粮/溃散/奇兵被歼/夺营失败均可直接收束，仍进入“败因归因”复盘；不补空回合。T2 的硬失败阈值负责保证前 3 回合不会单次归零。
3. **惨胜阈值暂定，不是最终值。** `supply<15`、`morale<30` 先作为 G1 纸面原型基准；T4 调价 ±20% 后，T6 必须重跑 §9.3/§9.4，必要时调整阈值。
4. **情报不做时效衰减。** 保持确定性、可复现；本版不引入 `intelAcquiredTurn`。
5. **R8“分兵烧粮”保留。** 按 `supply +6`、`hanCavalry.strength −1` 计入；T4 必须确认它不是支配策略（若过强，降低收益或增加暴露代价）。
6. **评分只进复盘页。** 不在主界面资源条显示总分，避免玩家把评分当胜利条件；可在复盘页显示三维分与等级。
7. **夺营死线修正。** §6.2 的 `checkHardFail` 从 `turnIndex >= 10` 改为 `turnIndex > 10`：第 10 回合仍可夺营，第 10 回合末（`turnIndex` 推进到 11）才锁定 `camp` 失败。T4/T6 的测试必须覆盖“第 10 回合夺营成功”和“第 10 回合未夺营失败”两条。
8. **新增 `zhaoMain.depth`（0–2）。** 让 R6/R7/R8“引得更远”有结算意义：R6 佯退 +1，R7 有序后撤 +1／死守 +0／反冲锋 −1，R8 等全部离营 +1（clamp 0–2）；T4 在第 8–9 回合用它调整回援速度/窗口质量。T5 用它在 `bank` 内做三档战线刻度，不再只做纯视觉 `bankDepth`。
9. **夺营前提。** `captured=true` 只能发生在赵军主力已 `engaged`（空营）或已被 T4 置为 `routed`／`escaped`（强攻成功）时；赵主仍在 `camp` 且未溃时，夺营直接失败。避免“两千骑占住六档主力”的空间矛盾。
10. **轻骑早出措辞统一。** 第 8 回合是窗口，不是“唯一可投入点”；第 6 回合起可提前投入，早出必被回救（§2.3 规则 1）。T3 R6 的“立即夺营”是高风险选项，不是规则冲突。
11. **T4 字段回填。** §10 已补 `columnMoving`、`flagCap`、`zhaoTurnedEarly`、`splitRaid`、`granaryBurned` 五个存档字段；§2.2 已补含义。`flagCap='none'` 表示不封顶，`'partial'` 表示只能部分换旗。`columnMoving` 在 R3 结算后复位。
12. **G1 复审追加（S 裁决，B 落地）。** ① `depth` 的主线落点写进 §2.3 规则 8：`深=2` 且 R9 夺营成功 → 轻骑损失 −1 档（下限 0），`depth` 仍不进 §6.1 任何条件行（规则 13）；② 接战 −6 只计一次、`A7-CHARGE` 的 −10 已含总攻 −6、选反冲锋无条件 `lineHeld=false`（规则 11）；③ `!captured` 不进入 R11，第 10 回合末锁 `camp` 并直接归因（规则 12）；④ `probe` 取回合开始值、夺营扣减后 `轻≤0` → `destroyed` 且 `captured=false`、夺营成功后 `guard` 保留数值仅显示清零——以上均为口径写死，不改数值模型。§8.1 历史路径校准值随之由 91 改为 **95**。

> 交接：T4 按 §9.1 挂成本、按 §5.1 调门槛、按修订后的 §6.2 实现硬失败；T5 按 §2.1 做守军档位可读；T6 复跑校准；T7 采用 §10 schema 与 §6.2 纯函数。**G1 复审后**：T6 按 §9.4 与 T4 §12 的新基线（TV1 评分 95、轻骑 0 损失；TV4/TV5-B 在 R10 末收束）复跑；T7 另需按 §2.3 规则 11–13 接线（接战只计一次／R11 进入条件／`depth` 不进结局）。
