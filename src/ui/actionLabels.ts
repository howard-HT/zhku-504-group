/**
 * UI-only action labels and short card copy (T8 formal text).
 *
 * Display names follow T3/T4; cost / risk / benefit strings quote the T4 §1
 * action table (§1.1–§1.5) and §4.2 supplements only. No numeric effect is
 * invented here: where T4 gives only a direction, the string stays qualitative.
 *
 * The engine remains the source of truth for costs and availability; this
 * module must never be imported by `src/core`. T9 still unifies the 史料 layering.
 */
import type { ActionId, GameState } from '../core/types'

export type RiskLevel = 'low' | 'mid' | 'high'

export interface ActionCopy {
  /** T3/T4 display name (T8 formalized). */
  readonly name: string
  /** Short cost summary shown in the card's top-right chip. */
  readonly cost: string
  readonly riskLevel: RiskLevel
  readonly riskLabel: string
  /** One short risk line. */
  readonly risk: string
  /** One short "what this buys" line. */
  readonly effect: string
}

export const ACTION_COPY: Record<ActionId, ActionCopy> = {
  'A1-MARCH': {
    name: '立即进军',
    cost: '粮 −3 · 本回合零情报',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '情报上限锁一档；粮道若已被窥伺，你不会知道',
    effect: '抢在合围前入道 · R3 少付 2 粮',
  },
  'A1-SCOUT': {
    name: '先派斥候',
    cost: '粮 −4',
    riskLevel: 'low',
    riskLabel: '低风险',
    risk: '只带回「垒高守严」，未必拿到拒谏',
    effect: '第一个情报源 · 通向「确认」',
  },
  'A1-FEINT': {
    name: '佯攻试探',
    cost: '粮 −5 · 气 −2',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '戒备 +1（门槛 −4）；净门槛只 +1',
    effect: '轻敌 +5 · 看赵军出兵速度',
  },
  'A2-INTERCEPT': {
    name: '截获军令',
    cost: '粮 −3 · 间者暴露',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '此前无来源时，只拿「粮道」一条，缺拒谏',
    effect: '情报源 截获 · 可能拿到拒谏',
  },
  'A2-BRIBE': {
    name: '收买吏卒',
    cost: '粮 −7 · 戒备 +1',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '比截获贵 4 粮、门槛再 −4；吏卒未必敢说全',
    effect: '不必先侦察，直接拿拒谏与营情（R9 夺营可减 1 档轻骑损）',
  },
  'A2-NOSCOUT': {
    name: '不查',
    cost: '粮 0',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '情报停在未知／存疑，第 6 回合看不懂空壁',
    effect: '省粮省机会 · 上限惨胜',
  },
  'A3-RUSH': {
    name: '轻装急进',
    cost: '粮 −6（行军 −4）· 气 −4',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '辎重掉队，队形散成一条线',
    effect: '天亮前占阵 · 抢突然性',
  },
  'A3-STEADY': {
    name: '稳步推进',
    cost: '粮 −2（行军 0）· 轻敌 −2',
    riskLevel: 'low',
    riskLabel: '低风险',
    risk: '天亮才到，赵军已列阵；准备分 −4',
    effect: '队形完整 · 粮草随行',
  },
  'A3-SPLIT': {
    name: '分兵护粮',
    cost: '粮 −4（行军 −2）· 气 −2',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '主 −1、轻 −1，奇兵规模下降',
    effect: '粮道稳固 · 维护 −1、免疫断粮',
  },
  'A4-BACKWATER': {
    name: '背水列阵',
    cost: '粮 0 · 气 0',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '无退路：正面一崩就全崩，奇兵失手无第二条路',
    effect: '轻敌 +8 · 士气损失 ×0.6',
  },
  'A4-TERRAIN': {
    name: '据险列阵',
    cost: '粮 0 · 气 0',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '轻敌 −8、门槛 −6，赵军不出，转消耗',
    effect: '可退可守 · 组织度保住',
  },
  'A4-HALF': {
    name: '半背水阵',
    cost: '粮 −1 · 气 −1',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '只有情报确认时才算固定正线；后队仍会跑',
    effect: '轻敌 +2 · 前队背水、后队接应',
  },
  'A5-WEAKNESS': {
    name: '继续示弱',
    cost: '气 −5',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '进场试探档已满时，额外 气 −4（真接触）',
    effect: '轻敌 +12（情报 2 时 +17）',
  },
  'A5-PROVOKE': {
    name: '派小队挑衅',
    cost: '粮 −2 · 气 −2 · 戒备 +1',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '戒备吃掉大半轻敌；戒备到顶时此令消失',
    effect: '轻敌 +9 · 测赵军出兵速度',
  },
  'A5-HIDEBANNER': {
    name: '藏起旗鼓',
    cost: '气 −3',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: 'R7 后撤额外 气 −2；赵军只派偏师，主力不动',
    effect: '轻敌 +6 · 门槛另 +4',
  },
  'A6-STORM': {
    name: '立即夺营',
    cost: '粮 −3 · 轻 3→1',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '早出必被回救、轻骑重创：夺营必失败，R9 再夺必被歼',
    effect: '唯一「现在」就动手的选项（此时没有空营）',
  },
  'A6-WAIT': {
    name: '再等一等',
    cost: '粮 −3',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '正面多撑一段（代价记在 R7 总攻）',
    effect: '保住窗口 · 等空营更彻底',
  },
  'A6-FEIGN': {
    name: '佯退诱敌',
    cost: '粮 −3 · 气 −6',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '结算后 气 ≤25 立刻丢阵线；后撤变溃退则奇兵也晚',
    effect: '深 +1 · 把赵军引得离营更远',
  },
  'A7-WITHDRAW': {
    name: '有序后撤',
    cost: '气 −8（背水 −5）＋总攻 −6',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '背水下 气 ≤20 会踩踏，主 −1；据险则市人真跑',
    effect: '深 +1 · 空壁最彻底',
  },
  'A7-HOLD': {
    name: '死守河岸',
    cost: '气 −4 ＋总攻 −6',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '窗口最差（深 +0）：赵军停在近处，回援距离短',
    effect: '稳住阵脚 · 伤亡较小',
  },
  'A7-CHARGE': {
    name: '反冲锋',
    cost: '气 −10（含总攻）· 深 −1',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '选它即放弃正兵固定：赵军 7–9 回合不减员、主 −1，R9 夺营基本必被回救',
    effect: '赵军 −1 档（补不回窗口）',
  },
  'A8-COMMIT-NOW': {
    name: '现在出击',
    cost: '粮 −2',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '深 0 时回援太快：轻 −2，R9 多半被歼',
    effect: '轻骑受命 · 不再等',
  },
  'A8-WAIT-ALL': {
    name: '等赵军全部离营',
    cost: '粮 −3',
    riskLevel: 'low',
    riskLabel: '低风险',
    risk: '正面继续流血；赵军若已回身，等到的是回援',
    effect: '深 +1 · 夺营时轻骑少折一档（深 2）',
  },
  'A8-BURN': {
    name: '分兵烧粮',
    cost: '粮 +6 · 轻 −1',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '回援提前：R10 全换旗／喊话不可用，夺营后 气 −4；救急不救穷',
    effect: '守备 −1 · R9 得粮 +8→+2',
  },
  'A9-FLAGTOWER': {
    name: '直取旗台',
    cost: '粮 −3',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '按守备扣轻（1→−1、2→−2、3→需满编）；正线未固定被回救则得而复失',
    effect: '得粮 +8 · 气 +12 · 赵军 −1 档（深 2 少折一档）',
  },
  'A9-GATE': {
    name: '攻击营门',
    cost: '粮 −3',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '旗台未下 → 换旗封顶半旗，只能惨胜；慢，给守军组织时间',
    effect: '气 +8 · 得粮 +8 · 夺营稳',
  },
  'A9-FIRE': {
    name: '放火制造混乱',
    cost: '粮 −3 · 得粮 0',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '火起报信，回援更快（换旗封顶、气 −4）；烧掉自己要用的营垒',
    effect: '守备 −1 · 轻骑不扣档',
  },
  'A10-FLAG-ALL': {
    name: '全部换旗',
    cost: '粮 −1',
    riskLevel: 'low',
    riskLabel: '低风险',
    risk: '封顶（半旗／回援提前）时不可用；没插满就撞上回援',
    effect: '气 +10 · 全营赤帜',
  },
  'A10-FLAG-PART': {
    name: '只换一部分',
    cost: '粮 0 · 半旗',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '半旗 → 赵王、陈馀可走脱，上限惨胜；它并不比全换更快或更省',
    effect: '气 +5 · 先换旗台与营门',
  },
  'A10-CALL': {
    name: '喊话劝降',
    cost: '粮 0',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '一开口即暴露人少；情报不足时喊错对象',
    effect: '气 +7 · 赵军 −1 档',
  },
  'A10-STORM': {
    name: '强攻旗台',
    cost: '粮 −3 · 气 −6 · 主 −1',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '守备 3 时必败，代价照付；主分支通常走不到这一步',
    effect: '强攻夺营 · 成功也仅惨胜',
  },
  'A11-PINCER': {
    name: '前后夹击',
    cost: '粮 −3 · 气 −6',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '赵军仍厚（≥4 档）则对撞：主 −1、额外 气 −6，溃散不成立',
    effect: '赵军 −1 档 · 战果最大（史实路径）',
  },
  'A11-GAP': {
    name: '留缺口',
    cost: '粮 −2 · 气 −2',
    riskLevel: 'low',
    riskLabel: '低风险',
    risk: '放走主力，陈馀、赵王歇可能走脱；只能惨胜',
    effect: '少死斗 · 赵军有序退走',
  },
  'A11-PURSUE': {
    name: '追击到底',
    cost: '粮 −5 · 气 −12',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '同条件下比夹击多付 2 粮 6 气；赵军 ≥3 档必死战，溃散不成立',
    effect: '赵军 −2 档 · 追出阵外',
  },
  'A12-BACKWATER': {
    name: '归因「背水之勇」',
    cost: '只写归因 · 0 粮',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '日志无背水即判「选择不支持这个结论」，归因 4 分',
    effect: '报告归因 ＝ 背水之勇',
  },
  'A12-CAVALRY': {
    name: '归因「奇兵之巧」',
    cost: '只写归因 · 0 粮',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '轻骑 <2 档 → 归因 12 分；隐去赵军空壁的原因',
    effect: '报告归因 ＝ 奇兵之巧',
  },
  'A12-FORESIGHT': {
    name: '归因「先知与条件」',
    cost: '只写归因 · 0 粮',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '四条件不齐 → 10 分；不齐且已败则转败因归因',
    effect: '报告归因 ＝ 先知与条件',
  },
  'S-HOLD': {
    name: '对峙待变',
    cost: '粮 −5（护粮 −1）· 气 −2',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '每回合如此，拖到粮尽或第 10 回合死线',
    effect: '拖一日 · 赵军不出、只袭粮道',
  },
  'S-BURN': {
    name: '分兵烧粮',
    cost: '粮 +6（净 +1）· 轻 −1',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: 'R7/R8 可用（守备 3 时，只能烧一次）；R9 得粮降为 +2；不解决死线',
    effect: '守备 3→2 · 打开强攻窗口',
  },
  'S-STORM': {
    name: '强攻营垒',
    cost: '粮 −3 · 气 −6 · 主 −1',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '守备 3 时必败，代价照付；成功也仅惨胜',
    effect: '先迫赵军出营，再判夺营',
  },
  'S-NIGHT-SAVE': {
    name: '回救粮道',
    cost: '合计 粮 −2 · 气 −3（含维护）',
    riskLevel: 'mid',
    riskLabel: '中风险',
    risk: '保粮折气；戒备 +1 只作复盘，不回写门槛',
    effect: '粮道保住 · 免断粮',
  },
  'S-NIGHT-IGNORE': {
    name: '不理',
    cost: '合计 粮 −5 · 气 −2',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '干耗：本回合没有新信息，只剩倒计时',
    effect: '维持现状 · 粮道任其被抢',
  },
  'S-NIGHT-TRAP': {
    name: '将计就计',
    cost: '合计 粮 −3 · 气 −4（含维护）',
    riskLevel: 'high',
    riskLabel: '高风险',
    risk: '守备 ≤2 时减守被下限吃掉，白付；守备 3 时才是出路',
    effect: '守备 −1（下限 1）· 开 R10 强攻出口',
  },
}

export function actionCopy(id: ActionId): ActionCopy {
  return ACTION_COPY[id]
}

/** Dynamic state-aware hint shown on action cards so players don't have to do mental math. */
export function actionContextHint(state: GameState, id: ActionId): string | null {
  switch (id) {
    case 'A3-RUSH':
      return state.columnMoving ? '已行军折后：本令实付粮 −4' : null
    case 'A3-STEADY':
      return state.columnMoving ? '已行军折后：本令实付粮 0（仅回合维护）' : null
    case 'A3-SPLIT':
      return state.columnMoving ? '已行军折后：本令实付粮 −2' : null
    case 'A9-FLAGTOWER':
    case 'A9-GATE': {
      const guard = state.zhaoCamp.guard
      if (guard === 3 && state.hanCavalry.strength < 3) {
        return '当前守备 3 且轻骑未满编：夺营必败（轻 −1）'
      }
      const base = guard === 1 ? 1 : 2
      if (state.zhaoMain.depth === 2) {
        return `当前守备 ${guard} · 深 2 减免：预计轻骑 −${Math.max(0, base - 1)}`
      }
      if (state.intelTags.includes('camp')) {
        return `当前守备 ${guard} · 营情减免：预计轻骑 −${Math.max(0, base - 1)}`
      }
      return `当前守备 ${guard} · 深 ${state.zhaoMain.depth}：预计轻骑 −${base}`
    }
    case 'S-STORM':
    case 'A10-STORM': {
      const guard = state.zhaoCamp.guard
      const main = state.hanMain.strength
      if (guard <= 2 && main >= 2) {
        return `当前守备 ${guard} · 主力 ${main}：强攻可成（上限惨胜）`
      }
      return `当前守备 ${guard} · 主力 ${main}：强攻必败（代价照付）`
    }
    default:
      return null
  }
}

const LETTERS = ['甲', '乙', '丙', '丁', '戊', '己'] as const

export function actionLetter(index: number): string {
  return LETTERS[index] ?? '令'
}
