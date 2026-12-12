/**
 * 军需五卡：粮、气、情报、轻敌、深。
 *
 * These are read-only projections of GameState with thresholds documented in
 * T2/T4. The UI never writes resource values.
 */
import type { Event, GameState } from '../core/types'

interface ResourcePanelProps {
  readonly state: GameState
  readonly lastEvents?: readonly Event[]
}

function netDelta(events: readonly Event[] | undefined, field: string): number {
  if (!events || events.length === 0) return 0
  let total = 0
  for (const ev of events) {
    if (ev.field !== field) continue
    if (typeof ev.oldValue === 'number' && typeof ev.newValue === 'number') {
      total += ev.newValue - ev.oldValue
    }
  }
  return total
}

function DeltaBadge({ delta, testId }: { delta: number; testId: string }) {
  if (delta === 0) return null
  const sign = delta > 0 ? '+' : '−'
  const cls = delta > 0 ? 'rc-delta up' : 'rc-delta down'
  return (
    <span className={cls} data-testid={testId}>
      {sign}
      {Math.abs(delta)}
    </span>
  )
}

function supplyTier(supply: number): { label: string; tone: 'warn' | 'zhu' | 'ink' } {
  if (supply < 20) return { label: '缺粮', tone: 'zhu' }
  if (supply < 35) return { label: '临界', tone: 'warn' }
  return { label: '稳', tone: 'ink' }
}

function moraleTier(morale: number): { label: string; tone: 'warn' | 'zhu' | 'ink' } {
  if (morale <= 15) return { label: '溃散', tone: 'zhu' }
  if (morale < 30) return { label: '低', tone: 'warn' }
  return { label: '稳', tone: 'ink' }
}

function confidenceTier(confidence: number): { label: string; tone: 'warn' | 'zhu' | 'ink' } {
  if (confidence >= 70) return { label: '骄', tone: 'zhu' }
  if (confidence >= 55) return { label: '渐骄', tone: 'warn' }
  return { label: '平', tone: 'ink' }
}

const icons = {
  supply:
    'M9 8 7 3l5 1 5-1-2 5M8 8h8M9 9C6 11 3 14 4 18q1 4 8 3 7 1 8-3c1-4-2-7-5-9m-3 3v6m-3-3h6m-5-2 1 1m3-1-1 1m-1 1-3 3m3-3 3 3',
  morale:
    'M4 9q-2 5 0 10c3 2 13 2 16 0q2-5 0-10M4 9c2-3 14-3 16 0-2 3-14 3-16 0M4 17q8 3 16 0M3 2l7 6M21 2l-7 6M6 13v1m4 0v1m4-1v1m4-2v1',
  intel: 'M4 4v16m4-17v18M12 4v16m4-17v18m4-17v16M2 8h20M2 16h20',
  confidence: 'M5 3v19M4 3h2M5 5c5-5 10 4 16 0l-3 5 3 4c-6 4-11-5-16 0m4-6 5 2-5 1Z',
  depth: 'M4 20q-2-4 0-8l4-1q3 2 2 7l-6 2Zm1 3 5-2M14 11q-2-6 1-9l4 1q2 4 0 9l-5-1Zm0 3 4 1',
} as const

interface ResourceCardProps {
  readonly id: keyof typeof icons
  readonly label: string
  readonly value: number
  readonly max: 2 | 100
  readonly tier: string
  readonly note: string
  readonly delta: number
  readonly tone?: 'ink' | 'warn' | 'zhu'
  readonly thresholds?: readonly [number, number]
}

function ResourceCard({
  id,
  label,
  value,
  max,
  tier,
  note,
  delta,
  tone,
  thresholds,
}: ResourceCardProps) {
  return (
    <article className={`res-card ${tone ?? 'ink'}`} aria-label={label}>
      <div className="rc-top">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={icons[id]} />
        </svg>
        <h3>{label}</h3>
        <span className="rc-tier">{tier}</span>
      </div>
      <div className="rc-val">
        <span className={delta === 0 ? '' : 'rc-roll'} key={value}>
          {delta !== 0 && <span aria-hidden="true">{value - delta}</span>}
          {value}
        </span>
        <span className="rc-max">/{max}</span>
        <DeltaBadge key={`delta-${value}`} delta={delta} testId={`delta-${id}`} />
      </div>
      {max === 2 ? (
        <div className="rc-segs" aria-hidden="true">
          {[1, 2].map((step) => (
            <span key={step} className={step <= value ? 'on' : ''} />
          ))}
        </div>
      ) : (
        <div className="rc-scale">
          <span className="rc-fill" style={{ width: `${value}%` }} />
          {thresholds?.map((threshold, index) => (
            <b
              className={index ? 'rc-thresh soft' : 'rc-thresh'}
              key={threshold}
              data-testid={`${id}-thresh-${threshold}`}
              style={{ left: `${threshold}%` }}
              title={`${label} · ${index ? '预警线' : '临界线'} ${threshold}`}
            />
          ))}
        </div>
      )}
      <p className="rc-note">{note}</p>
    </article>
  )
}

export function ResourcePanel({ state, lastEvents }: ResourcePanelProps) {
  const supply = supplyTier(state.supply)
  const morale = moraleTier(state.morale)
  const confidence = confidenceTier(state.zhaoConfidence)
  const upkeep = state.supplyLineSecured ? 1 : 2
  const depth = state.zhaoMain.depth

  return (
    <section className="panel res-panel">
      <div className="panel-head">
        <h2>军需</h2>
        <span className="note">轻敌度不能单独决定出营</span>
      </div>
      <div className="res-grid">
        <ResourceCard
          id="supply"
          label="粮草"
          value={state.supply}
          max={100}
          tier={supply.label}
          tone={supply.tone}
          thresholds={[20, 35]}
          note={`缺粮线 20 · 维护 −${upkeep}`}
          delta={netDelta(lastEvents, 'supply')}
        />
        <ResourceCard
          id="morale"
          label="士气"
          value={state.morale}
          max={100}
          tier={morale.label}
          tone={morale.tone}
          thresholds={[15, 30]}
          note={`溃散线 15 · 阵线${state.hanMain.lineHeld ? '整' : '未整'}`}
          delta={netDelta(lastEvents, 'morale')}
        />
        <ResourceCard
          id="intel"
          label="情报"
          value={state.intel}
          max={2}
          tier={['无', '单源', '足'][state.intel]}
          note={state.intelSources.map(sourceLabel).join(' + ') || '尚无来源'}
          delta={netDelta(lastEvents, 'intel')}
        />
        <ResourceCard
          id="confidence"
          label="轻敌度"
          value={state.zhaoConfidence}
          max={100}
          tier={state.gateScore === null ? confidence.label : '已判定'}
          tone={confidence.tone}
          note={
            state.gateScore === null ? 'R6 判定线 55 / 70' : `判定分 ${state.gateScore} · 已冻结`
          }
          delta={netDelta(lastEvents, 'zhaoConfidence')}
        />
        <ResourceCard
          id="depth"
          label="纵深"
          value={depth}
          max={2}
          tier={['近壁', '中段', '临水'][depth]}
          note={['回援最近', '回援渐近', '回援最远'][depth]}
          delta={netDelta(lastEvents, 'zhaoMain.depth')}
        />
      </div>
    </section>
  )
}

function sourceLabel(source: GameState['intelSources'][number]): string {
  switch (source) {
    case 'scout':
      return '斥候'
    case 'intercept':
      return '截获'
    case 'bribe':
      return '收买'
    default:
      return source
  }
}
