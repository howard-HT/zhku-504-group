/**
 * 空壁三档：空壁 1 / 半空 4 / 坚守 9，四重编码（章、点、出营数、守军数）。
 */
import { getDerivedView } from '../core/derive'
import type { GameState } from '../core/types'
import { campStampOf } from './status'

interface CampTierPanelProps {
  readonly state: GameState
}

const TIERS = [
  { rank: '1', label: '一档·空壁', dots: 1, desc: '主力尽出' },
  { rank: '4', label: '四档·半空', dots: 4, desc: '四出二留' },
  { rank: '9', label: '九档·坚守', dots: 9, desc: '主力未出' },
] as const

export function CampTierPanel({ state }: CampTierPanelProps) {
  const stamp = campStampOf(state)
  const derived = getDerivedView(state)
  const currentRank = stamp.rank
  const sortie =
    state.zhaoSortie === null
      ? '未决'
      : state.zhaoSortie === 'none'
        ? '0/6'
        : state.zhaoSortie === 'partial'
          ? '4/6'
          : '6/6'
  const guardShown = state.zhaoCamp.captured ? 0 : state.zhaoCamp.guard

  return (
    <section className="panel sortie-panel">
      <div className="panel-head">
        <h2>赵营态势</h2>
        <span className={`camp-stamp ${stamp.tone}`}>{stamp.label}</span>
      </div>
      <div className="tier-rows">
        {TIERS.map((tier) => {
          const current = currentRank === tier.rank
          return (
            <div className={`tier-row ${current ? 'cur' : ''}`} key={tier.rank}>
              <span className="tier-name">{tier.label}</span>
              <span className="tier-dots">
                {Array.from({ length: tier.dots }, (_, index) => (
                  <i key={index} />
                ))}
              </span>
              <span className="tier-desc">{tier.desc}</span>
            </div>
          )
        })}
      </div>
      <div className="tier-foot">
        <span className="sortie-count">出营 {sortie}</span>
        <span className="camp-total">
          营内守军<b>{guardShown}</b>
        </span>
        <span className="camp-tier">
          {stamp.rank === '—' ? stamp.note : `${stamp.label} ${stamp.rank}`} · 留守{' '}
          {derived.campReserve}
        </span>
      </div>
    </section>
  )
}
