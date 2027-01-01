import type { ResultsFilterSelection } from '@stylistic/core'
import type { FlowState } from '../../flow/flow.types'
import type { CardHandlers } from '../card/card.types'

/** What the results screen draws. */
export interface ResultsModel {
  state: FlowState
  filter: ResultsFilterSelection
  /** The inline filter panel is open. */
  filterOpen: boolean
  resolving: { [id: string]: boolean }
  navigationNotes: { [id: string]: string }
  resolutionNotes: { [id: string]: string }
  feedbackOpen: { [id: string]: boolean }
  feedbackComments: { [id: string]: string }
  strip?: { id: number; markedCount: number; profile: string | undefined; folding: boolean }
  /** The strip's entrance already ran in an earlier draw: show it still instead of fading it in again. */
  stripPlayed?: boolean
  /** Word has been busy with resolutions for a while. */
  wordSlow: boolean
  trackedNotice: string
  /** The hub answers editorial questions for this pane. */
  canInquire: boolean
  /** The flow can update pending proposals. */
  canUpdate: boolean
  editing: { [id: string]: { text: string; note?: string } }
  updating: { [id: string]: boolean }
  announcement?: { id: string; text: string }
}

/** What the results screen reports back. */
export interface ResultsHandlers extends CardHandlers {
  onToggleFilters(): void
  /** Applies a selection; `focusKey` is set when the focused chip disappears (after removing one). */
  onFilterChange(selection: ResultsFilterSelection, focusKey?: string): void
  onClearFilters(): void
  onDiscardAll(): void
}
