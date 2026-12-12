# T18：修复与回归记录

> 范围：T16 内容四项 + T17 P0-1/P1-1/P1-2 + UI 文案收口。
> 未改 12 回合结构、未改核心胜负条件、未改存档格式。

## 1. 修复项

| 项 | 修复 | 证据 |
|---|---|---|
| T16-1 复盘必要项 | 加入“背水（取消退路）”；删除地形/时机机械条件 | `src/ui/debriefCopy.ts`；`t18-content-fix.png` |
| T16-2 陈馀口诀异文 | R1/R5 补“倍则战（一本作倍则战之）” vs《谋攻》“五则攻之，倍则分之” | `src/ui/turnCopy.ts`；`docs/content/game-text.md` |
| T16-3 R4 七条件 | 玩家可见注列出七条，并写“背水不是胜利条件” | 同上 |
| T16-4 陈馀动机 | `TurnCopy.enemyResponse`，R2 原文卡下常显义兵/诸侯谓吾怯/口诀 | `src/ui/QuoteCard.tsx` |
| T17 P0-1 | `S-BURN` 扩到 R7/R8；仅 `guard===3`，只能烧一次 | `src/core/actions.ts`、`src/data/actions.ts`、测试 |
| T17 P1-1 | `A10-FLAG-PART` 粮耗 `−1 → 0` | 测试与 TV2 基线 |
| T17 P1-2 | `A10-STORM` 改为“可达但非常规”；文档覆盖旧结论 | T4 §13、T6 §15 |
| UI 文案 | S-BURN 不可用原因加“守备已损”；FLAG-PART 显示粮 0 | `availability.ts`、`actionLabels.ts` |

## 2. 新基线

| 路径 | 结果 |
|---|---|
| TV1 | historical，粮 20／气 51／轻 3／95 甲 |
| TV2-PART | pyrrhic，粮 27／气 46／轻 2／54 丁 |
| TV2-ALL | pyrrhic，粮 26／气 51／59 丁 |
| TV3 | defeat/cavalry，粮 31／气 17／轻 0 |
| TV4 | defeat/camp，16／43 |
| TV5-A | pyrrhic，14／43 |
| TV5-B | defeat/camp，13／39 |

## 3. 坚守 R7

- 必跑 TV4/TV5（轻 3）：`['S-HOLD','S-BURN']`。
- R7 落 `S-BURN`：R8 只剩 `['S-HOLD']`，guard 2、轻 2、粮 37。
- R7 未烧：R8 仍 `['S-HOLD','S-BURN']`。
- 残留：轻 1 的 94/388 个可达坚守 R7 状态仍只有 `S-HOLD`；接受为早损轻骑的条件收束，不新增第 44 个行动。

## 4. 验证

- `npm run typecheck`：通过。
- `npm test`：12 个文件、**167 条**通过。
- `npm run build`：通过。
- 控制台异常：0。

## 5. 未关闭 / 转 T19

1. **N-5**：`S-NIGHT-SAVE` 仍实践偏强；本轮不改，留 T19 平衡观察。
2. **P0-1 残留**：轻 1 的坚守 R7 单行动；必跑路径已修，接受边缘收束。
3. **真人试玩**：T17 未做 3–5 名真人；G4 若严格要求需补。
4. **Windows `.exe`**：T19 在 Parallels Windows VM 内构建/启动/存档/退出验收。

## 6. 结论

内容四项与 P0-1/P1-1/P1-2 已关闭；G4 可进入“T19 打包 + 最终复验”，N-5 与轻 1 边缘保留为已知项。
