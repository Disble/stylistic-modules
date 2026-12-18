import type { LedgerEntry, ResultsPanelCardState } from '@stylistic/ui'
import type { Card } from '../review/review.types'
import { reviewRecordOf, suggestionOf } from './paneCards.helpers'

/** The cards of the note's review as the shared ledger entries the pane restores its results from. */
export function toLedgerEntries(cards: ReadonlyArray<Card>): LedgerEntry[] {
  return cards.map((card) => ({ analysisId: '', recordedAt: '', isSelection: false, suggestion: suggestionOf(card), review: reviewRecordOf(card) }))
}

/** What the pane shows for a card of the panel, in the words of the note's card status. */
function statusInPanel(card: ResultsPanelCardState): Card['status'] | 'resolving' {
  if (card.isResolving) return 'resolving'
  if (card.isFailed) return 'not-applied'
  return card.state === 'accepted' || card.state === 'rejected' ? card.state : 'pending'
}

/**
 * Whether the panel already shows the cards in the state they have in the note's review. The panel settles an
 * accept, a reject or a discard by itself; the review only has to replace it when the two disagree. A card the panel is
 * still resolving agrees with every answer but "not applied", which the panel cannot give.
 */
export function cardsMatchPanel(cards: ReadonlyArray<Card>, panel: ReadonlyArray<ResultsPanelCardState>): boolean {
  if (cards.length !== panel.length) return false
  const shown = new Map(panel.map((card) => [card.suggestion.id, statusInPanel(card)]))
  return cards.every((card) => {
    const status = shown.get(card.id)
    return status === 'resolving' ? card.status !== 'not-applied' : status === card.status
  })
}
