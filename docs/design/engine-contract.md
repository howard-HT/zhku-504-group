# T7：技术架构与模块契约（不含 UI）

> 归属：C（引擎）｜审核门：G2｜波次：Wave 2
>
> 输入：[执行手册](../兵棋推演-执行手册.md) §3.4、§4（T7）、§5、§6（G2）、§9；[技术栈 ADR](tech-stack.md)；[T2 状态模型](state-model.md) §6.2、§10、§13；[T4 行动/AI](action-ai-table.md) §3、§9、§12；[T5 地图/单位](map-units.md) §8。
>
> **本文与 T7 代码都不包含 UI。** 不定义颜色、字体、间距、布局、组件、主题 token、地图或 mockup，不把 UI 方向板或视觉评审文档作为输入。视觉实现从 T11 起由 D 负责。

---

## 0. 范围

### 0.1 本任务交付

1. Vite + React + TypeScript + Electron 的可构建骨架。
2. `GameState`、`Action`、`Event`、`BattleOutcome` 等类型契约（`src/core/types.ts`）。
3. 最小场景占位（`src/data/scenario.ts`）：只有元数据与空表，不含 12 回合正文。
4. Electron main / preload：安全窗口、开发/生产加载分支、零 IPC。
5. Windows x64 打包配置（NSIS + portable、asar、`release/`）。
6. 本契约文档：模块边界、接口、不可变更新、所有权、测试入口、后续接线点。

### 0.2 本任务不做

- 不实现状态机、行动结算、赵军 AI、结局判定、评分（T10/T12）。
- 不实现存档、读档、重置（T10）。
- 不写 12 回合文本、原文卡、引文（T8/T9）。
- 不写任何 React 可见组件、CSS 规则、SVG 地图、主题变量（D：T11–T14）。
- 不安装依赖、不执行 `vite build` / `tsc` / `electron-builder`。
- 不引入后端、网络请求、大模型调用或运行时外部资源。

### 0.3 当前骨架的预期外观

浏览器打开后为**空白页**：`src/app.tsx` 的 `App` 返回 `null`；
`index.html` 只有空 `#root`；`src/styles/theme.css` 只有一行注释。
这是 T7 的验收状态，不是加载失败。

---

## 1. 目录与依赖方向

```text
electron/
  main.ts              BrowserWindow、生命周期、导航/权限封锁（无规则）
  preload.ts           contextBridge 只读对象；零 IPC
src/
  core/
    types.ts           T7 类型契约（本文件描述）
  data/
    scenario.ts        T7 场景元数据占位；无正文、无行动效果
  styles/
    theme.css          T7 占位注释；D 从 T11 起接管
  app.tsx              应用壳：T7 返回 null
  main.tsx             React 入口：只挂载 <App />
index.html             空 #root，无标题/文案/样式
tests/                 Vitest（E 维护；T7 不存在）
docs/design/           T2–T6 与本文
```

### 1.1 允许的依赖方向

| 模块 | 允许依赖 | 禁止依赖 |
|---|---|---|
| `src/core/**` | 仅 `src/core/**` 与标准 TS/JS | React、DOM、Electron、`src/ui`、`src/data`、Node API |
| `src/data/**` | `src/core/types`、其他 `src/data` | React、DOM、Electron、UI 组件 |
| `src/ui/**`、`src/map/**`（D） | `src/core/types`、`src/data` 的只读值、自身样式 | 结算实现、Electron、Node、直接写 `GameState` |
| `src/app.tsx` | `src/core`、`src/data`、`src/ui` | 结算规则内联、Node/Electron |
| `src/main.tsx` | `react`、`react-dom/client`、`./app` | 业务逻辑、样式规则 |
| `electron/**` | `electron`、Node 内置模块 | `src/core`、`src/data`、任何游戏规则 |
| `src/styles/**`（D） | CSS / CSS Variables | 业务逻辑、内联颜色散落在组件 |

### 1.2 硬规则

1. `core/` 必须能在 Node 环境单测，不依赖 DOM。
2. `ui/` 只读状态、只发 `Action`；不得包含 `supply ± n` 一类结算。
3. Electron main 只负责窗口与加载；不得读写存档、不得判定胜负。
4. 文案从 `src/data/` 读取，不得写死在 `core/` 或 `ui/`。
5. 渲染进程不得访问 Node；需要桌面能力时走 preload 白名单（见 §9）。

---

## 2. 状态契约

`GameState` 的字段、默认值与范围直接采用
[T2 §10](state-model.md)，并合并 [T4 §9.1](action-ai-table.md) 的五个存档字段。
唯一命名修正是 **`hanCavalry.zone` 默认 `hills`**（T5 §8.1 明确取消 T2 旧名
`rear`；T2 §10 已同步为 `hills`，T7 不保留双写）。

### 2.1 字段分组

| 组 | 字段 | 约束 |
|---|---|---|
| 元信息 | `version`、`turnIndex`、`phase` | `version === 1`；`turnIndex` 1–12；`phase ∈ brief/decision/resolve/attribution/ended` |
| 核心资源 | `supply`、`morale` | 0–100 整数，写入层 `clamp` |
| 情报 | `intel`、`intelSources`、`intelTags` | `intel ∈ 0/1/2`；`intel = min(2, 独立来源数)`；不做时效衰减 |
| 赵军心理 | `zhaoConfidence`、`zhaoAlert`、`zhaoSortie`、`gateScore` | `zhaoConfidence` 0–100，第 6 回合后冻结；`zhaoAlert` 0–2；`gateScore` 判定后冻结 |
| 汉军主力 | `hanMain.*` | `zone ∈ approach/pass/bank`；`strength` 0–3；`formation` 见枚举 |
| 汉军轻骑 | `hanCavalry.*` | `zone ∈ hills/camp`；`strength` 0–3；`status ∈ intact/spent/destroyed` |
| 赵军主力 | `zhaoMain.*` | `zone ∈ camp/bank`；`strength` 0–6；`depth ∈ 0/1/2` |
| 赵军营垒 | `zhaoCamp.*` | `guard` 0–3；`flag ∈ none/partial/full` |
| 分支标记 | `supplyLineSecured`、`hanShowedWeakness`、`hanHiddenBanner`、`arriveEarly`、`siegeBranch`、`columnMoving`、`flagCap`、`zhaoTurnedEarly`、`splitRaid`、`granaryBurned` | 全部为 bool 或二值枚举 |
| 收束 | `failureLocked`、`battleOutcome`、`reportAttribution`、`earlyEnd` | 见 §5.3 写入时机 |
| 复盘 | `score`、`log` | `score` 只读于判定；`log` 只追加 |

### 2.2 默认值（T2 §10）

```text
version=1, turnIndex=1, phase='brief'
supply=60, morale=55, intel=0, intelSources=[], intelTags=[]
zhaoConfidence=40, zhaoAlert=0, zhaoSortie=null, gateScore=null
hanMain:  zone='approach', strength=3, formation=null,
          noRetreat=false, engaged=false, lineHeld=false
hanCavalry: zone='hills', strength=3, hidden=true,
          committed=false, status='intact'
zhaoMain: zone='camp', strength=6, depth=0, committed=false,
          engaged=false, routed=false, escaped=false, cutOff=false
zhaoCamp: guard=3, captured=false, retaken=false, flag='none'
supplyLineSecured=false, hanShowedWeakness=false, hanHiddenBanner=false
arriveEarly=false, siegeBranch=false, columnMoving=false, flagCap='none'
zhaoTurnedEarly=false, splitRaid=false, granaryBurned=false
failureLocked=null, battleOutcome=null, reportAttribution=null
earlyEnd=false, score=null, log=[]
```

### 2.3 不变量（必须单测）

1. `flag !== 'none'` ⇒ `zhaoCamp.captured === true`（T2 §2.3 规则 4）。
2. `zhaoMain.routed || zhaoMain.escaped` ⇒ `zhaoMain.engaged === true`（T5 §8.5）。
3. `hanCavalry.zone === 'camp'` ⇒ `hanCavalry.committed === true`（T5 §8.5）。
4. `zhaoSortie === 'none'` ⇒ 第 7–10 回合 `hanMain.engaged === false`（T5 §8.5）。
5. `battleOutcome` 只允许在 R11 末或硬失败时写入一次；重复写入抛错。
6. `turnIndex === 12` 时只有 `reportAttribution`、`score`、`log` 可变；
   其他字段写入抛错（T2 §10 约束 2）。
7. 任何状态写入必须带 `reasonKey`（T2 §10 约束 3）。
8. 派生量不进入 `GameState`：`turnsRemaining`、`probe`、`campReserve`、
   `campStatus`、`campOccupancy`、`cavalryLook`、`bankDepth`、`demoralized`、
   `arrows` 一律由纯函数/UI 只读派生。

### 2.4 `hanCavalry.zone` 口径提示

T2 §10 已同步默认 `'hills'`，T5 §8.1 规定统一为 `'hills'`。T7 采用 `'hills'`；
无需再做字段勘误，T10 不保留双名或迁移分支。

---

## 3. 动作契约

### 3.1 类型

```ts
interface Action {
  readonly id: ActionId
  readonly turnIndex: number
}

interface ActionDefinition {
  readonly id: ActionId
  readonly reasonKey: ReasonKey
}
```

- `ActionId` 枚举了 T4 §1 的 36 个主行动、`A10-STORM` 收束行动和 6 个坚守分支
  `S-*` 行动（共 43 个），集中在 `src/core/types.ts` 的 `ACTION_IDS`。
- 每个回合只解决**一个** `Action`。
- `ActionDefinition` 只是静态元数据；**可用条件和数值效果不进入类型层**，由 T12 的
  行动表实现为纯谓词与纯结算。
- 行动名称、按钮文案、失败警告归 T8；引擎只认 `ActionId` 与 `reasonKey`。

### 3.2 行动表归属

| 内容 | 归属 | 计划位置 |
|---|---|---|
| 36 主行动 + `S-*` 的可用条件、状态增减 | T12（C） | `src/data/actions.ts` |
| 行动主 `reasonKey` | T12（C） | 同上 |
| 行动显示文案与风险警告 | T8（A） | `src/data/turns.ts` 或内容模块 |
| 按钮、面板、布局 | D（T11） | `src/ui/**` |

T7 的 `src/data/scenario.ts` 中 `actionTable` 为空数组，只占位。

### 3.3 可用条件规则

- 谓词签名固定为 `(state: GameState) => boolean`，纯函数。
- 每回合必须至少有 1 个可用行动；`!captured` 的 R10 与坚守 R10 允许仅 1 个
  （T4 §1.5 N-3），不得为了凑数新增行动。
- 任何路径不得出现 0 个合法行动（T4 §3 规则 13）。

---

## 4. 事件日志契约

```ts
interface Event {
  readonly turnIndex: number
  readonly phase: GamePhase
  readonly field: string        // 例：'supply'、'zhaoMain.depth'
  readonly oldValue: StateValue
  readonly newValue: StateValue
  readonly reasonKey: ReasonKey
}
```

1. **一写一日志**：每个字段变更都产生一条 `Event`；禁止无来源数值变动。
2. **只追加**：`log = [...state.log, event]`，不得修改旧条目。
3. **顺序稳定**：同一次结算内按实际写入顺序记录，保证复现与回看。
4. **确定性**：禁止 `Math.random`、`Date.now`、`performance.now` 参与结算或日志。
5. **命名空间**：`ACT_*`、`MOD_*`、`ZHAO_*`、`INTEL_*`、`CAMP_*`、`CAVALRY_*`、
   `LINE_*`、`BATTLE_*`、`SIEGE_*`、`ATTR_*`（T4 §9.4）。
6. **仅日志量**：`probeTier` 只写日志字段，不进 `GameState`（T4 §9.3）。
7. **R12 隔离**：第 12 回合只允许 `reportAttribution`、`score`、`log` 三类事件；
   结算层必须先断言其余字段快照相等。

---

## 5. 结算接口

T7 **只声明契约**；T10/T12 实现。以下签名是模块边界，文件名可在 T10 落地时微调，
但输入/输出与纯度要求不变。

### 5.1 纯函数签名

```ts
// T10：初始状态与回合驱动
createInitialState(scenarioMeta): GameState
applyAction(state: GameState, action: Action): ResolutionResult

// T12：赵军 AI、回合门、夺营、结局、评分
resolveZhaoAI(stateAtTurnStart: GameState, action: Action): ResolutionResult
resolveGate(state: GameState): ResolutionResult            // 仅 R6
resolveCamp(state: GameState, actionId: ActionId): ResolutionResult
resolveBattleOutcome(state: GameState): BattleOutcome      // 纯读
checkHardFail(state: GameState): FailureCode | null        // 纯读
scoreRun(state: GameState): ScoreState                     // 纯读

// 派生（不入存档）
probeOf(stateAtTurnStart: GameState, actionId: ActionId): 0 | 1 | 2
getDerivedView(state: GameState): DerivedView
```

约束：

- 所有 `state` 入参按 `Readonly<GameState>` 对待，返回新对象。
- `resolveBattleOutcome`、`checkHardFail`、`scoreRun` 不接收写权限。
- `probeOf` 的 `stateAtTurnStart` 固定为“本回合行动结算前”的值，禁止结算后重算
  （T4 §2.1、R-13）。
- `resolveCamp` 必须按 T4 §3 规则 3a–3e 的顺序实现：前提 → 成本 → 回救 → 成功 →
  归零；`deep=2` 减免只在 R9 成功分支生效。
- `checkHardFail` 的夺营死线是 `turnIndex > 10`，不是 `>= 10`（T2 §13.7）。

### 5.2 每回合五步

严格按 T2 §3.1 / T4 §0：

1. **展示**：UI 读取内容（D；引擎只提供数据）。
2. **决策**：UI 产生 `Action`。
3. **行动结算**：写入增减与日志；第 3 回合后复位 `columnMoving`。
4. **回合门**：R6 `gateScore` → `zhaoSortie`；R10 末夺营死线；R11 末 `battleOutcome`。
5. **维护与检查**：`supply −2`（`supplyLineSecured` 时 −1）→ 缺粮 → 溃散 →
   硬失败 → `turnIndex + 1`。

**阈值时点**：所有阈值比较使用“行动结算后、维护前”的值；维护只决定下一回合起点。
**坚守 R9 例外**：`S-NIGHT-*` 的 `粮` 已含维护，引擎不得再追加一次维护
（T4 §1.5 规则 14）。

### 5.3 写入时机（唯一性）

| 字段 | 唯一允许写入点 |
|---|---|
| `zhaoSortie`、`gateScore` | R6 回合门；之后冻结 |
| `zhaoMain.depth` | R6 `A6-FEIGN`、R7 三种后撤、R8 `A8-WAIT-ALL`；`clamp(0,2)`；R9 只读 |
| `zhaoCamp.captured` | R9 `A9-*`、R10 `A10-STORM`/`S-STORM`、R6 早出（必失败，写 false 路径） |
| `zhaoCamp.retaken` | R9 回救判定；置 true 时 `captured=false` |
| `zhaoCamp.flag` | R10；仅在 `captured=true` 时可非 `none` |
| `hanMain.lineHeld` | R7 末一次性判定；R8–R11 只读 |
| `failureLocked` | 每回合第 5 步 `checkHardFail`，或 R10 末 `camp` |
| `battleOutcome` | R11 末 `resolveBattleOutcome`，或硬失败立即写入；只一次 |
| `reportAttribution` | R12 行动；只一次，且不改变战斗状态 |
| `score` | R12 归因后；只读计算，不反写判定 |

---

## 6. 不可变更新

1. `GameState` 及所有子结构声明为 `readonly`；数组用 `readonly T[]`。
2. 禁止 `state.supply -= 2`、`state.log.push(...)`、就地改嵌套对象。
3. 统一写入助手（T10 实现）签名建议：

```ts
interface PatchResult {
  readonly state: GameState
  readonly events: readonly Event[]
}

writeField(state, field, nextValue, reasonKey, phase): PatchResult
```

写入助手负责：范围 `clamp`（`supply`/`morale` 0–100，`strength` 0–3、
`zhaoMain.strength` 0–6、`depth` 0–2、`zhaoAlert` 0–2）→ 生成 `Event` →
返回新 `GameState`。任何绕过助手的写入视为契约违规。

4. `Object.freeze` 不是必需，但 T10 应在开发模式对初始状态做一次深冻结测试，
   防止误改。
5. 存档时 `JSON.parse(JSON.stringify(state))` 即可；不存函数、Map、Set、Date。

---

## 7. 存档（T10）

- 存储：`localStorage`，建议键 `beishui.save.v1`；T10 可改键名，但必须写入 README。
- 内容：完整 `GameState` + 保存时间戳（时间戳只用于显示，不参与结算）。
- 版本：`version=1`；新字段都有默认值，旧档按默认值补齐，不做隐式迁移。
- 读取：必须是纯 JSON；校验 `version`、`turnIndex`、关键枚举；损坏档返回错误，
  由 UI 决定提示（T7 不写提示）。
- 重置：删除存档并调用 `createInitialState`；不得复用旧对象。
- 安全：不用 `eval`、不反序列化可执行内容、不接受外部 URL 注入。

---

## 8. 赵军 AI 契约

- 单入口 `resolveZhaoAI(stateAtTurnStart, action)`，纯函数，返回
  `ResolutionResult`。
- 决策量只有五个：`zhaoSortie`、`probe`（派生）、`depth`、`guard`、
  `engaged/routed/escaped`（T4 §2.1）。
- `zhaoConfidence` 只在 R1–R6 变化，R6 判定后冻结。
- `probe` 不存档；`probeOf` 用回合开始值，四个行动覆盖为 0。
- `A6-STORM` 不写 `committed`、不改 `zone`；R6 早出必失败。
- 同状态同行动必须逐字段相等（可用“跑两遍深比较”做单测）。

---

## 9. Electron 壳与 IPC

### 9.1 窗口配置

| 项 | 值 |
|---|---|
| 尺寸 | 1440×900，最小 1280×800（`tech-stack.md` §4） |
| `contextIsolation` | `true` |
| `nodeIntegration` | `false` |
| `sandbox` | `true` |
| `webSecurity` | `true` |
| `webviewTag` | `false` |
| 新窗口 | 一律 `deny` |
| 外部导航/重定向 | 仅允许 dev server 或 `dist/` 的 `file://` |
| 权限请求 | 一律拒绝 |
| 开发加载 | `http://localhost:5173`（可用 `VITE_DEV_SERVER_URL` 覆盖） |
| 生产加载 | `dist/index.html` |

### 9.2 IPC 最小化

T7 当前 **零 IPC 通道**。`preload.ts` 只暴露：

```ts
window.desktop = {
  isDesktop: true,
  platform: NodeJS.Platform,
  electronVersion: string
}
```

规则：

1. 不暴露 `ipcRenderer`、`require`、`process` 或任意 Node 模块给页面。
2. 未来若需文件导出/原生对话框，必须：先在本文登记通道名、请求/响应 schema、
   失败语义，再在 `preload.ts` 用 `invoke` 白名单暴露单一函数。
3. 主进程必须校验 sender 与参数；不得接受任意路径、任意 shell 命令。
4. 游戏规则、存档、AI、结局判定不得放进主进程。

### 9.3 为什么 `base: './'`

生产环境通过 `file://` 加载 `dist/index.html`；绝对 `/assets/...` 会解析到文件系统
根目录导致白屏。`vite.config.ts` 固定 `base: './'`，任何改动需在 Windows `.exe`
中重新验证。

---

## 10. 构建与产物

| 命令 | 作用 | 产物 |
|---|---|---|
| `npm run dev` | Vite 开发服务器 | 内存 |
| `npm run build` | `tsc --noEmit` + `vite build` | `dist/` |
| `npm run build:electron` | `tsc -p tsconfig.node.json` | `dist-electron/main.js`、`preload.js` |
| `npm run electron:dev` | 编译 Electron + 启动非打包窗口 | 无 |
| `npm run preview` | 预览 `dist/` | 无 |
| `npm run dist:win` | 构建 + electron-builder | `release/*.exe` |
| `npm test` | Vitest | 无 |

- `dist/`、`dist-electron/`、`release/` 均被 `.gitignore` 忽略。
- `asar: true`；打包文件只含 `dist/**` 与 `dist-electron/**`（`package.json` 自动包含）。
- 产物名含版本：`beishui-zhiqian-<version>-win-x64-setup.exe` /
  `...-portable.exe`。
- 不联网、不加载 CDN/外部字体；所有资源本地化。
- 单页应用，T7 不引入 router；若 T11 后需要路由，必须用 hash 模式以兼容 `file://`。

---

## 11. 测试入口

- 运行器：Vitest，配置在 `vite.config.ts` 的 `test` 段，`environment: 'node'`。
- 目录：`tests/**/*.test.ts(x)`；T7 交付时为空，`passWithNoTests: true` 只是骨架期
  权宜，T10 起必须由真实用例取代。
- 所有权：`tests/core/**` 由 C 在 T10/T12 添加；`tests/integration/**`、`docs/qa/**`
  由 E 维护。
- 核心测试不依赖 DOM/React/Electron。

**T10/T12 必须覆盖（最低）**：

1. T2 §6.4 四条背水隔离用例（`noRetreat=true` 其余全 false → `defeat`，
   四条件全齐但 `noRetreat=false` → `historical` 等）。
2. 第 6 回合门槛边界：54/55、69/70。
3. `checkHardFail` 的 `turnIndex > 10` 死线：R10 夺营成功 vs 未夺营。
4. `resolveCamp` 的 3a–3e、`guard` 档位、`depth=2` 减免、轻骑归零。
5. R11 `battleOutcome` O1–O6，含 `escaped` 与代价线。
6. R12 隔离：归因前后 T4 §1.4 列出的战斗字段全部不变。
7. 事件顺序与 `reasonKey`；同输入跑两遍深比较相等。
8. T4 §5 的 TV1–TV5 作为集成夹具（数值见 T4 §12.5）。

---

## 12. 所有权（C / D / E）

| 路径 | Owner | 说明 |
|---|---|---|
| `src/core/**`、`src/data/**` | C | 类型、状态机、结算、AI、存档 |
| `src/app.tsx`、`src/main.tsx` | C | 薄壳；D 通过 `src/ui` 组合，不在此写规则 |
| `index.html` | C（共享） | 仅结构；视觉由 D 的组件决定 |
| `electron/**`、`package.json`、`tsconfig*.json`、`vite.config.ts`、`electron-builder.yml` | C（T7 预置） | T19/E 接管发布配置前，改动需 S 批准 |
| `src/ui/**`、`src/map/**`、`src/styles/**` | D | 从 T11 起；`theme.css` 是共享主题层 |
| UI 方向与视觉评审文档 | D | C 不读不写 |
| `tests/**`、`docs/qa/**`、`dist/**`、`release/**` | E | `tests/core` 由 C 贡献，E 维护整体 |
| `README.md` | E（T19 接管） | T7 按任务要求预置，后续由 E 更新发布说明 |
| `docs/design/T2–T6` | B | C 只读 |
| `docs/任务看板.md`、执行手册 | S | 子智能体不直接改 |

---

## 13. T10 / T12 / T13 接线点

### 13.1 T10：状态机、存档、事件日志

- 新建 `src/core/state.ts`：`createInitialState`、`applyAction` 五步骨架、
  `writeField`、日志追加、R12 守卫。
- 新建 `src/core/derive.ts`：`getDerivedView`、`turnsRemaining`（如需）。
- 新建 `src/core/save.ts`：localStorage 读写、重置、版本检查。
- 调试开关：由应用层或测试读取 `import.meta.env.DEV`，决定是否把
  `ResolutionResult.events` 输出到控制台；`core/` 保持纯函数，不读环境变量、
  不渲染调试面板。
- 不碰 UI；不引入 React。完成后把“如何用纯函数跑一回合”写进 README 或本文补注。

### 13.2 T12：行动结算、AI、结局

- `src/data/actions.ts`：43 个 `ActionDefinition` + 可用条件 + 效果数据。
- `src/core/actions.ts`：每个 `ActionId` 的确定性效果；R3 `columnMoving` 折扣；
  R9 夺营；R10 换旗/强攻；R11；R12。
- `src/core/zhao-ai.ts`：`resolveZhaoAI`、`probeOf`、R6 门槛、`depth` 写入。
- `src/core/resolve.ts`：`resolveCamp`、`resolveBattleOutcome`、`checkHardFail`。
- `src/core/score.ts`：`scoreRun`，只读。
- 实现依据：T4 §3 的 14 条耦合规则 + T2 §5/§6。不得改 36 个主行动或新增选项。
- 结束条件：TV1–TV5 可复现；3 种结局可触发；无死路；R12 隔离断言通过。

### 13.3 T13：复盘、证据与归因页

- D 只读：`GameState.log`、`score`、`battleOutcome`、`reportAttribution`、
  `failureLocked`、`getDerivedView`、内容层的原文卡。
- 引擎需提供稳定的只读选择器（可放 `src/core/selectors.ts`），不得让 UI 重算规则。
- 复盘页不得写 `GameState`；归因只经 `A12-*` 行动写入。
- 缺失条件提示由引擎选择器给出结构化数据，文案由 T8 提供。

---

## 14. “不含 UI”的证据

| 检查点 | T7 状态 |
|---|---|
| `src/app.tsx` | `App(): null`，无 JSX 元素、无文案、无 className |
| `index.html` | 只有 `#root` 与入口 script；无标题、无文本、无 style |
| `src/styles/theme.css` | 仅一行注释；无选择器、颜色、字体、间距 |
| `src/ui/`、`src/map/` | 不存在 |
| UI 方向板 / 视觉评审文档 | 未读取、未修改 |
| Electron | 只设窗口尺寸与安全项；不设 `backgroundColor`、主题或自定义标题栏 |
| 依赖 | 无 UI 组件库、无图标库、无字体包 |

D 从 T11 起在 `src/ui/`、`src/map/`、`src/styles/` 实现视觉；C 不代写。

---

## 15. G2 待 S 审核的问题

1. **依赖版本未实测**：`package.json` 采用 React 18.3 / Vite 5.4 / Electron 33 /
   electron-builder 25 / Vitest 2.1 的保守范围；T7 未安装依赖，未跑 `tsc`/`vite`。
   是否接受“版本在 T10 开工前首次 `npm install` 时锁定”？
2. **`electron:dev` 两终端流程**：未引入 `concurrently`/`wait-on`/`cross-env`，
   需先 `npm run dev` 再 `npm run electron:dev`。是否接受，或要求 T10 增加一条
   单命令启动脚本（会增加 3 个 devDependency）？
3. **零 IPC 取舍**：T7 不暴露 `ipcRenderer`；若 T13/T19 需要“导出战报文件”，
   需新增最小 IPC。是否现在预留通道，还是等需求确认后再加？
4. **README / 构建配置所有权**：T7 按任务要求创建 `README.md` 与打包配置；手册中
   README 归 E。建议 T19 起移交 E，T7 到 T18 由 C 维护，是否确认？
5. **`passWithNoTests`**：骨架期 `npm test` 以 0 用例通过；T10 是否要求立即移除该
   开关并强制至少 N 条核心测试？
6. **`hanCavalry.zone` 命名**：T2 §10 已同步为 `'hills'`，与 T5 §8.1 一致；
   是否由 B 在 T2 补勘误，避免 T10 存档字段双名？
7. **macOS 交叉构建**：`dist:win` 在 macOS 可能依赖 Wine；验收以 Parallels Windows
   VM 为准。是否确认 T19 只在 Windows VM 内产出最终 `.exe`？
8. **`App` 返回 null 的检查方式**：T7 交付用静态检查（源码返回 null、无 JSX）；
   未运行浏览器/Electron。是否要求 T10 开工前补一次 `npm install` + 冒烟截图？

## 16. S 审核裁决（G2）

**T7 结论：通过。** 架构与契约可进入 T10；T7 不含 UI，符合用户要求。

1. **版本**：接受当前保守版本；T10 首次 `npm install` 时锁定 lockfile。若安装/构建暴露不兼容，再升到当前稳定版，不改变架构。
2. **两终端**：接受 `electron:dev` 两终端流程；T10 可加 `concurrently`/`wait-on`，但不是 G2 阻断项。
3. **零 IPC**：MVP 保持零 IPC；T13/T19 需要导出战报时再按 §9.2 登记最小通道，不提前暴露。
4. **README/构建所有权**：T7–T18 由 C 维护；T19 起移交 E，最终 README 与打包由 E 收口。
5. **`passWithNoTests`**：T10 开工即移除，强制核心状态机/结算/AI 测试；不得以 0 用例交付。
6. **`hanCavalry.zone`**：T2 §10 已改为 `'hills'`，与 T5 一致；T10 不保留 `rear` 双名。
7. **Windows 产物**：T19 只在 Parallels Desktop 的 Windows 10/11 x64 VM 内产出并验收最终 `.exe`；macOS 构建仅作备选。
8. **T10 开工检查**：T10 必须先 `npm install`，跑 `typecheck`、`build`、空页面冒烟截图，再写业务逻辑；冒烟页仍不得引入正式 UI。
