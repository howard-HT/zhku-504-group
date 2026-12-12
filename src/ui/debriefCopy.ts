/**
 * T13 debrief copy (UI only).
 *
 * Sources:
 * - `docs/content/game-text.md` §4 (endings / three review lines / what-if)
 * - `docs/content/source-notes.md` §9 (three-layer labels) and §12 (what-if)
 * - `docs/ui/ui-direction.md` §5 (A+B base, C restraint for the review page)
 *
 * This module contains no rules and never writes `GameState`. Condition values
 * are read from the state; every displayed number comes from `score.ts` or a
 * stored field. Missing free-form numbers are deliberately left unknown.
 */
import { attributionConsistent, cavalryLossRate, costHit, fourConditionsMet } from '../core/outcome'
import type { Attribution, BattleOutcome, GameState } from '../core/types'
import { FAILURE_LABEL } from './status'

export interface EndingLine {
  readonly label: string
  readonly text: string
}

export interface EndingCopy {
  /** Page kicker: review vs defeat attribution. */
  readonly reviewTitle: string
  readonly kicker: string
  readonly title: string
  readonly tone: 'historical' | 'pyrrhic' | 'defeat'
  readonly summary: readonly string[]
  readonly lines: readonly EndingLine[]
}

export const ENDING_COPY: Readonly<Record<BattleOutcome, EndingCopy>> = {
  historical: {
    reviewTitle: '复盘',
    kicker: '战报汇编 · 第十二回合 · 归因已封',
    title: '历史性胜利',
    tone: 'historical',
    summary: [
      '井陉口破赵。陈馀斩于泜水，赵王歇被禽〔史实〕。',
      '汉军所恃者，不是背水：是情报先到、赵军空壁、两千赤帜同时成立〔推断〕。',
      '背水只做了它那三件事——锁退路、抬轻敌、让「市人」不跑〔推演〕。',
    ],
    lines: [
      { label: '你付了什么', text: '粮、气、轻骑的损失，与「等」掉的时间。' },
      {
        label: '你等到了什么',
        text: '陈馀拒谏、赵军空壁、营垒可夺——三件都不是你能命令的。',
      },
      {
        label: '你不能复制什么',
        text: '把「必要条件」当「充分条件」。下一仗换个对手，这套就是送死。',
      },
    ],
  },
  pyrrhic: {
    reviewTitle: '复盘',
    kicker: '战报汇编 · 第十二回合 · 代价已记账',
    title: '惨胜',
    tone: 'pyrrhic',
    summary: [
      '赵军溃了，营垒也夺下了，账却不好看：粮、气或轻骑，至少一样触了线〔推演〕。',
      '这不是「差一点的历史性胜利」，是条件被削过之后的胜利：你还站着，但下一仗的本钱少了一截。',
    ],
    lines: [
      {
        label: '哪条线被踩了',
        text: '粮 <15／气 <30／放走主力／轻骑损失 ≥50%，逐条对照日志。',
      },
      { label: '哪一步省错了', text: '省情报、省示弱、省等待，最后都记在代价栏。' },
      {
        label: '能不能更好',
        text: '四条件里缺的那一条，就是下一局第一个要补的动作。',
      },
    ],
  },
  defeat: {
    reviewTitle: '败因归因',
    kicker: '战报汇编 · 早收束 / 败因归因',
    title: '失败',
    tone: 'defeat',
    summary: [
      '败因不是「没敢背水」，而是某一条必要条件没成立〔推断〕。',
      '没情报 → 看不懂空壁；没示弱 → 赵军不出；没奇兵 → 夺不下营；没等到全部离营 → 被回援夹住。',
      '背水从来不是保险；它只是把「退」这个选项拿掉〔推演〕。',
    ],
    lines: [
      { label: '锁在哪', text: '缺粮／溃散／奇兵被歼／夺营失败／坚守拖败，按败因锁点名。' },
      {
        label: '哪一回合埋的',
        text: '回到第一次「省掉」的动作，而不是最后一回合。',
      },
      { label: '下一次改什么', text: '在 1–5 回合补条件，别在第 9 回合赌运气。' },
    ],
  },
}

export interface ScoreDimension {
  readonly key: 'prepare' | 'cost' | 'attribution'
  readonly label: string
  readonly max: number
  readonly note: string
}

/** Maxima follow `score.ts`: 16+12+8+4 / 15+12+8 / 25. */
export const SCORE_DIMENSIONS: readonly ScoreDimension[] = [
  {
    key: 'prepare',
    label: '条件准备',
    max: 40,
    note: '情报、出营、奇兵、先到',
  },
  {
    key: 'cost',
    label: '代价控制',
    max: 35,
    note: '粮、气、轻骑损失',
  },
  {
    key: 'attribution',
    label: '归因正确',
    max: 25,
    note: '归因与日志是否相符',
  },
]

export const ATTRIBUTION_REVIEW: Readonly<
  Record<Attribution, { readonly title: string; readonly comment: string }>
> = {
  backwater: {
    title: '背水之勇',
    comment: '你选了一个好听的原因。若日志里没有背水，这句话就是事后贴金。',
  },
  cavalry: {
    title: '奇兵之巧',
    comment: '你选了一个专业的原因。但奇兵能进空营，是因为陈馀把营门打开了。',
  },
  foresight: {
    title: '先知与条件',
    comment: '你选了一个难看的原因。它和日志对得上，也让你下一仗少送一次死。',
  },
}

export function scoreTotalNote(state: GameState): string {
  const score = state.score
  if (score === null) return '归因尚未写入，评分待定。'
  if (state.battleOutcome === 'defeat') return '败局也评分：它记录的是条件与归因，不是胜负本身。'
  if (score.total >= 90) return '四条件与代价线都经得起日志复核。'
  if (score.total >= 75) return '路径成立，但有一到两处可以更早补。'
  return '先看缺失条件，再看归因是否与日志相符。'
}

/* ------------------------------------------------------------------ */
/* Condition checklist                                                 */
/* ------------------------------------------------------------------ */

export type ConditionTone = 'ok' | 'bad' | 'warn' | 'info'

export interface ConditionRow {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly tone: ConditionTone
  readonly note: string
}

export interface ConditionGroup {
  readonly key: string
  readonly title: string
  readonly note: string
  readonly rows: readonly ConditionRow[]
}

const SORTIE_LABEL: Readonly<Record<string, string>> = {
  full: '尽出',
  partial: '半出',
  none: '未出',
}

function sortieValue(state: GameState): string {
  if (state.zhaoSortie === null) return '未决'
  return SORTIE_LABEL[state.zhaoSortie] ?? state.zhaoSortie
}

function flagValue(state: GameState): string {
  if (state.zhaoCamp.flag === 'full') return '已全换'
  if (state.zhaoCamp.flag === 'partial') return '只换一半'
  return '仍是赵帜'
}

function depthValue(state: GameState): string {
  if (state.zhaoMain.depth === 2) return '2 · 临水'
  if (state.zhaoMain.depth === 1) return '1 · 中段'
  return '0 · 近壁'
}

export function conditionGroupsOf(state: GameState): readonly ConditionGroup[] {
  const four = fourConditionsMet(state)
  const cost = costHit(state)
  const loss = cavalryLossRate(state)
  const cavalryReady = state.hanCavalry.committed && state.hanCavalry.strength >= 1

  return [
    {
      key: 'four',
      title: '四条件',
      note: four ? '四条件齐' : '缺一条就不成立',
      rows: [
        {
          key: 'intel',
          label: '情报',
          value: `${state.intel} / 2`,
          tone: state.intel === 2 ? 'ok' : 'bad',
          note: '未知 → 存疑 → 确认；只有确认才看得懂空壁。',
        },
        {
          key: 'sortie',
          label: '赵军出营',
          value: sortieValue(state),
          tone: state.zhaoSortie === 'full' ? 'ok' : state.zhaoSortie === 'partial' ? 'warn' : 'bad',
          note: '尽出才有空壁；半出只到半空；未出是坚守分支。',
        },
        {
          key: 'cavalry',
          label: '奇兵',
          value: `${state.hanCavalry.strength}/3 · ${state.hanCavalry.committed ? '已受命' : '待命'} · ${cavalryStatusLabel(state)}`,
          tone: cavalryReady ? 'ok' : state.hanCavalry.status === 'destroyed' ? 'bad' : 'warn',
          note: '投入且至少存一档；被歼即锁败，夺营没有第二只手。',
        },
        {
          key: 'camp',
          label: '夺营',
          value: state.zhaoCamp.captured ? '已夺' : state.zhaoCamp.retaken ? '得而复失' : '未夺',
          tone: state.zhaoCamp.captured ? 'ok' : 'bad',
          note: '只有夺营才开 R11；R10 末仍未夺营即锁败。',
        },
        {
          key: 'flag',
          label: '换旗',
          value: flagValue(state),
          tone: state.zhaoCamp.flag === 'full' ? 'ok' : state.zhaoCamp.flag === 'partial' ? 'warn' : 'bad',
          note: '全换才是四条件之一；半换只到惨胜上限。',
        },
      ],
    },
    {
      key: 'cost',
      title: '代价线',
      note: cost ? '至少一条被踩' : '均未踩线',
      rows: [
        {
          key: 'supply',
          label: '粮线',
          value: `${state.supply} / ≥15`,
          tone: state.supply >= 15 ? 'ok' : 'bad',
          note: '粮 <15 即触代价线，四条件齐也只能惨胜。',
        },
        {
          key: 'morale',
          label: '气线',
          value: `${state.morale} / ≥30`,
          tone: state.morale >= 30 ? 'ok' : 'bad',
          note: '气 <30 即触代价线；气 ≤15 直接溃散。',
        },
        {
          key: 'cavalry-loss',
          label: '轻骑损失',
          value: `${Math.round(loss * 100)}% / <50%`,
          tone: loss < 0.5 ? 'ok' : 'bad',
          note: '损失 ≥50% 即触代价线；奇兵被歼另锁败。',
        },
        {
          key: 'escape',
          label: '放走主力',
          value: state.zhaoMain.escaped ? '已走脱' : '未走脱',
          tone: state.zhaoMain.escaped ? 'bad' : 'ok',
          note: '赵军主力走脱即触代价线。',
        },
      ],
    },
    {
      key: 'story',
      title: '位置与叙事（不判胜负）',
      note: '只解释过程',
      rows: [
        {
          key: 'line',
          label: '阵线',
          value: state.hanMain.lineHeld ? '阵线整' : '阵线未整',
          tone: state.hanMain.lineHeld ? 'ok' : 'warn',
          note: '阵线整不参与胜负判定；它说明正兵有没有固定住敌人。',
        },
        {
          key: 'depth',
          label: '离营深度',
          value: depthValue(state),
          tone: 'info',
          note: '离营深度只影响夺营损耗，不是新的胜利条件。',
        },
      ],
    },
  ]
}

function cavalryStatusLabel(state: GameState): string {
  if (state.hanCavalry.status === 'destroyed') return '已歼'
  if (state.hanCavalry.status === 'spent') return '已耗'
  return '完整'
}

export interface ConditionHint {
  readonly key: string
  readonly tone: 'bad' | 'warn' | 'ok'
  readonly text: string
}

/**
 * Missing-condition hints. Each line names the missing item first, then the
 * consequence in this run. No hint invents a number or a rule.
 */
export function conditionHintsOf(state: GameState): readonly ConditionHint[] {
  const hints: ConditionHint[] = []
  const loss = cavalryLossRate(state)

  if (state.failureLocked !== null) {
    hints.push({
      key: 'failure',
      tone: 'bad',
      text: `败因锁：${FAILURE_LABEL[state.failureLocked]}。回到第一次省掉的动作，而不是最后一回合。`,
    })
  }
  if (state.intel < 2) {
    hints.push({
      key: 'intel',
      tone: 'bad',
      text: '情报未到 2/2：R6 读不懂空壁，R9 夺营与 R11 追击都少一层把握。',
    })
  }
  if (state.zhaoSortie !== 'full') {
    hints.push({
      key: 'sortie',
      tone: state.zhaoSortie === 'partial' ? 'warn' : 'bad',
      text:
        state.zhaoSortie === 'partial'
          ? '赵军只半出营：营垒不是空壁，四条件不齐，结局封顶惨胜。'
          : '赵军未尽出：空壁没有发生，夺营换旗都失去前提。',
    })
  }
  if (!(state.hanCavalry.committed && state.hanCavalry.strength >= 1)) {
    hints.push({
      key: 'cavalry',
      tone: state.hanCavalry.status === 'destroyed' ? 'bad' : 'warn',
      text: '奇兵未投入或已折损：夺营没有第二只手；被歼即直接锁败。',
    })
  }
  if (!state.zhaoCamp.captured) {
    hints.push({
      key: 'camp',
      tone: 'bad',
      text: '未夺营：R11 不开启；R10 末的夺营判定会把局面锁成败局。',
    })
  }
  if (state.zhaoCamp.flag !== 'full') {
    hints.push({
      key: 'flag',
      tone: state.zhaoCamp.flag === 'partial' ? 'warn' : 'bad',
      text: '未全换旗：赵军回头看不见全壁赤帜；只换一部分只到惨胜上限。',
    })
  }
  if (state.supply < 15) {
    hints.push({
      key: 'supply',
      tone: 'bad',
      text: '粮线被踩（<15）：即使四条件齐，也只能记惨胜。',
    })
  }
  if (state.morale < 30) {
    hints.push({
      key: 'morale',
      tone: 'bad',
      text: '气线被踩（<30）：代价栏已经写不下「历史性胜利」。',
    })
  }
  if (loss >= 0.5) {
    hints.push({
      key: 'cavalry-loss',
      tone: 'bad',
      text: '轻骑损失 ≥50%：奇兵完成了任务，但下一仗的本钱少了一截。',
    })
  }
  if (state.zhaoMain.escaped) {
    hints.push({
      key: 'escape',
      tone: 'bad',
      text: '放走赵军主力：战果不完整，代价线因此被踩。',
    })
  }

  if (hints.length === 0) {
    hints.push({
      key: 'none',
      tone: 'ok',
      text: '无缺失：四条件齐、代价线未踩。可以复盘，但不要把它当成可复制的模板。',
    })
  }
  return hints
}

/* ------------------------------------------------------------------ */
/* Three-layer notes                                                   */
/* ------------------------------------------------------------------ */

export type NoteTag = '史实' | '推断' | '推演'

export interface LayeredNote {
  readonly tag: NoteTag | null
  readonly text: string
}

/**
 * Parse `〔史实〕…；〔推断〕…；〔推演〕…` into fixed-order segments. If a note
 * has no tag, it is returned as a single untagged segment (never invented).
 */
export function parseLayeredNote(note: string): readonly LayeredNote[] {
  const pattern = /〔(史实|推断|推演)〕/g
  const matches = [...note.matchAll(pattern)]
  if (matches.length === 0) return [{ tag: null, text: note.trim() }]
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length
    const end = matches[index + 1]?.index ?? note.length
    return { tag: match[1] as NoteTag, text: note.slice(start, end).trim() }
  })
}

/* ------------------------------------------------------------------ */
/* Anti-success conclusion & what-if                                   */
/* ------------------------------------------------------------------ */

export const IRREPRODUCIBLE = {
  title: '背水不可复制',
  equation: ['必要', '≠', '充分', '≠', '原因'] as const,
  items: [
    {
      label: '必要',
      text: '情报、背水（取消退路，抬轻敌致赵军尽出）、奇兵、夺营、全换旗——缺一条就够不到历史性胜利。背水是必要链条的一环，不是胜利条件。',
    },
    {
      label: '非充分',
      text: '全部成立，代价线一踩也只到惨胜；条件齐 ≠ 必胜，更不是「背水必胜」。',
    },
    {
      label: '非原因',
      text: '胜负 ＝ 韩信的设计 × 陈馀的失误 × 地形与时机。背水是设计的一部分，不是原因本身。',
    },
  ],
} as const

export const WHAT_IF = {
  title: '如果陈馀听李左车',
  tag: '条件推演 · 非史实',
  badge: '不提供可玩分支 · 不改本局胜负',
  condition:
    '李左车之计被采纳：奇兵三万从间道绝其辎重；赵军深沟高垒、坚营勿与战〔史实方案〕。',
  chain: [
    '汉军粮道被断。',
    '井陉道狭，汉军展不开。',
    '赵军不出，空壁不会发生。',
    '两千赤帜没有目标，夺营换旗无从实施。',
    '韩信是「市人」军队，不能持久——前不得斗、退不得还、野无所掠。',
    '结果可能是退兵，或在补给耗尽后陷入被动，或冒险强攻、付出更大代价。',
  ],
  conclusion:
    '井陉的胜利 ＝ 韩信的设计 × 陈馀的失误 × 地形与时机。缺一项，「背水」就只是死地，不是方法。',
  boundary:
    '这不是「改写历史」，是用反事实检验因果；不提供「如果」分支的胜负，也不改本局结果。',
  sourceNote:
    '条件取自《史记·淮阴侯列传》李左车语〔史实〕；推演链 1–6 只在「计被采纳」这一条件下成立〔推演〕。',
} as const

export const CLOSING = {
  text: '兵者，国之大事，死生之地，存亡之道，不可不察也。',
  source: '《孙子 · 计篇》',
  plain: '最好的胜利，是不把自己逼到背水；最深的兵法，是「先为不可胜」。',
  layer: '〔推断／结论〕',
} as const

/** True when the recorded attribution is supported by the player's own log. */
export function attributionMatchesLog(state: GameState): boolean | null {
  const attribution = state.reportAttribution
  if (attribution === null) return null
  return attributionConsistent(state, attribution)
}

export function attributionNote(state: GameState): string {
  const match = attributionMatchesLog(state)
  if (match === null) return '归因尚未写入；先回 R12 选择归因，再阅复盘。'
  if (match) return '归因与日志相符：这条原因能在这局的记录里找到依据。'
  return '归因与日志不符：只降复盘分，不改胜负。'
}
