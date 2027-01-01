import type { LedgerEntry, ResultsPanelCardState } from '@stylistic/ui'
import type { Card } from '../review/review.types'
import { reviewRecordOf, statusInPanel, suggestionOf } from './paneCards.helpers'

/** The cards of the note's review as the shared ledger entries the pane restores its results from. */
export function toLedgerEntries(cards: ReadonlyArray<Card>): LedgerEntry[] {
  return cards.map((card) => ({
    analysisId: '',
    recordedAt: '',
    isSelection: false,
    suggestion: suggestionOf(card),
    review: reviewRecordOf(card),
    ...(card.initialText !== undefined ? { initialText: card.initialText } : {}),
    ...(card.origin !== undefined ? { origin: card.origin } : {}),
    ...(card.consulted === true ? { consulted: true } : {})
  }))
}

/**
 * Whether the panel already shows the cards in the state they have in the note's review. The panel settles an
 * accept, a reject or a discard by itself; the review only has to replace it when the two disagree. A card the panel is
 * still resolving agrees with every answer but "not applied", which the panel cannot give.
 */
export function cardsMatchPanel(cards: ReadonlyArray<Card>, panel: ReadonlyArray<ResultsPanelCardState>): boolean {
  if (cards.length !== panel.length) return false
  const shown = new Map(panel.map((card) => [card.suggestion.id, card]))
  return cards.every((card) => {
    const panelCard = shown.get(card.id)
    if (!panelCard) return false
    const status = statusInPanel(panelCard)
    if (status === 'resolving') {
      if (card.status === 'not-applied') return false
    } else if (status !== card.status) {
      return false
    }
    const suggestion = suggestionOf(card)
    if (
      panelCard.suggestion.context !== suggestion.context ||
      panelCard.suggestion.anchor !== suggestion.anchor ||
      panelCard.suggestion.justification !== suggestion.justification
    ) {
      return false
    }
    // While a card updates, the UI outcome settles its new proposal and announcement itself.
    if (panelCard.isUpdating === true && card.status === 'pending') return true
    return (
      panelCard.suggestion.suggestedText === suggestion.suggestedText &&
      panelCard.initialText === card.initialText &&
      panelCard.origin === card.origin &&
      panelCard.consulted === card.consulted
    )
  })
}
