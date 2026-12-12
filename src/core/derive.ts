/**
 * T12 derived read-only views (T4 §9.3, T5 §8.3).
 *
 * Derived values are pure projections and must never be written back to
 * `GameState`. No DOM/React/Electron dependency.
 */
import type { CampStatus, DerivedView, GameState } from './types'

export type { DerivedView }

/** `captured` > `retaken` > undecided > empty/partial/siege (T5 §8.3). */
export function campStatusOf(state: GameState): CampStatus {
  if (state.zhaoCamp.captured) return 'captured'
  if (state.zhaoCamp.retaken) return 'retaken'
  if (state.zhaoSortie === null) return 'uncommitted'
  if (state.zhaoSortie === 'full') return 'empty'
  if (state.zhaoSortie === 'partial') return 'partial'
  return 'siege'
}

/** `full -> 0`, `partial -> 2`, everything else 0 (T5 §8.3). */
export function campReserveOf(state: GameState): 0 | 2 {
  return state.zhaoSortie === 'partial' ? 2 : 0
}

export function getDerivedView(state: GameState): DerivedView {
  return {
    campStatus: campStatusOf(state),
    campReserve: campReserveOf(state),
    bankDepth: state.zhaoMain.depth,
  }
}

/** T4 §9.3: seeing red banners is narrative/review-only, never a win line. */
export function isDemoralized(state: GameState): boolean {
  return state.zhaoCamp.flag !== 'none'
}

/** Turns left after the current one, derived from `turnIndex` only. */
export function turnsRemaining(state: GameState): number {
  return 12 - state.turnIndex
}
