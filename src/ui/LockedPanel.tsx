/**
 * 不可用命令：当前回合的状态锁优先，其后补最近的后继命令。
 * 原因只做说明；真正的可用性由引擎 availableActionIds 判定。
 */
import type { ActionId, GameState } from '../core/types'
import { lockedActions } from './availability'

interface LockedPanelProps {
  readonly state: GameState
  readonly available: readonly ActionId[]
}

export function LockedPanel({ state, available }: LockedPanelProps) {
  const rows = lockedActions(state, available)

  if (rows.length === 0) return null

  return (
    <details
      key={state.turnIndex}
      className="panel locked-panel"
      data-testid="locked-panel"
      name="battle-notes"
    >
      <summary>不可用军令（{rows.length}）</summary>
      <div className="lock-list">
        {rows.map((row) => (
          <div className="lock-row" key={`${row.kind}-${row.id}`} data-testid={`locked-${row.id}`}>
            <span className="lock-icon" aria-hidden="true" />
            <span className="lock-name">{row.name}</span>
            <span className="lock-reason">{row.reason}</span>
          </div>
        ))}
      </div>
    </details>
  )
}
