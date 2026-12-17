import type { HubSuggestion } from '@stylistic/hub-contract'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import { place, toCard, withCard } from './review.helpers'
import type { Acceptance, Placement, Review } from './review.types'

/** A new review of `text` from the hub's suggestions: it replaces any earlier review of the note. */
export function startReview(documentId: string, suggestions: ReadonlyArray<HubSuggestion>, text: string): Placement {
  const { cards, marks } = place(suggestions.map(toCard), text)
  return { review: { documentId, cards }, marks }
}

/** Locates the pending cards again in the note's current text; a card no longer found becomes not applied. Settled cards are not touched. */
export function restoreReview(review: Review, text: string): Placement {
  const pending = place(review.cards.filter((card) => card.status === 'pending'), text)
  const byId = new Map(pending.cards.map((card) => [card.id, card]))
  return { review: { documentId: review.documentId, cards: review.cards.map((card) => byId.get(card.id) ?? card) }, marks: pending.marks }
}

/**
 * Accepts a card. `rangeText` is what the note reads now where the card's mark sits (undefined when the mark is gone):
 * only a range that still reads as the card's original text takes the replacement.
 */
export function acceptCard(review: Review, id: string, rangeText: string | undefined): Acceptance {
  const card = review.cards.find((candidate) => candidate.id === id && candidate.status === 'pending')
  if (!card || card.proposed === undefined) return { review }
  if (rangeText !== undefined && rangeText === card.original) {
    return { review: withCard(review, id, (found) => ({ ...found, status: 'accepted' })), replacement: card.proposed }
  }
  return { review: withCard(review, id, (found) => ({ ...found, status: 'not-applied', failure: { reason: 'text-changed', message: PARAGRAPH_CHANGED_MESSAGE } })) }
}

/** Removes a card that was not applied from the review; any other card stays. */
export function discardCard(review: Review, id: string): Review {
  return { documentId: review.documentId, cards: review.cards.filter((card) => !(card.id === id && card.status === 'not-applied')) }
}

/** Rejects a card, or dismisses a comment: the text is not touched. */
export function rejectCard(review: Review, id: string): Review {
  return withCard(review, id, (card) => ({ ...card, status: 'rejected' }))
}
