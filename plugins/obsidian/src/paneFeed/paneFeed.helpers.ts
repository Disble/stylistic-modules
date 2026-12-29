import { ANALYSIS_CANCELLED_MESSAGE } from '@stylistic/design'
import type { ResultsPanelCardState, SelectionSnapshot, TaskpaneStatusType } from '@stylistic/ui'
import { cardsMatchPanel } from '../paneCards/paneCards'
import type { SessionState } from '../session/session.types'
import { NOTHING_SEEN } from './paneFeed.constants'
import type { ResultsPlan, Seen } from './paneFeed.types'
/** The selection of the open note as the shared pane's preview takes it. */
export function selectionSnapshotOf(selection: SessionState['selection']): SelectionSnapshot {
  return selection ? { hasSelection: true, charCount: selection.chars, preview: selection.preview } : { hasSelection: false, charCount: 0, preview: '' }
}

/** How the status bar colours what the session says: green when the author cancelled or the analysis simply found nothing. */
export function statusTypeOf(state: Pick<SessionState, 'message' | 'review'>): TaskpaneStatusType {
  return state.message === ANALYSIS_CANCELLED_MESSAGE || state.review?.cards.length === 0 ? 'success' : 'error'
}

/** A key that changes when the failure does, so the feed shows each failure once. */
export function failureKeyOf(failure: SessionState['failure']): string | undefined {
  return failure ? `${failure.retry}:${failure.message}` : undefined
}

/** What to do with the results panel so it shows the review: replace it only when it does not already show it, hide it behind the error screen of a query retry, and say how many suggestions the analysis placed. */
export function resultsPlanOf(state: SessionState, panel: ReadonlyArray<ResultsPanelCardState>, analysis: { ended: boolean; reviewBefore: SessionState['review']; shownReview?: string }): ResultsPlan {
  const cards = state.review?.cards ?? []
  const sameReview = analysis.shownReview === state.review?.documentId
  const replace = sameReview && cardsMatchPanel(cards, panel) ? 'keep' : cards.length > 0 ? 'restore' : 'reset'
  const isNewReview = analysis.ended && !state.failure && state.review !== analysis.reviewBefore
  return { replace, hidden: state.failure?.retry === 'query', placed: isNewReview ? cards.filter((card) => card.status !== 'not-applied').length : 0 }
}

/** The key of what the author has selected, so the feed shows each selection once. */
export function selectionKeyOf(selection: SessionState['selection']): string | undefined {
  return selection ? `${selection.chars}:${selection.preview}` : undefined
}

/**
 * What the feed has seen after this change. What the session says while the analysis runs is shown when it ends, so
 * it stays unseen until then.
 */
export function seenAfter(state: SessionState, before: Seen): Seen {
  const held = state.busy ? (before.busy ? before : NOTHING_SEEN) : undefined
  return { busy: state.busy, message: held ? held.message : state.message, failure: held ? held.failure : failureKeyOf(state.failure), tokenMissing: state.tokenMissing, selection: selectionKeyOf(state.selection) }
}
