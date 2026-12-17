import type { HubSuggestion } from '@stylistic/hub-contract'
import { locateInNote } from '../noteText/noteText'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import type { Acceptance, Card, Mark, Placement, Review } from './review.types'

function toCard(suggestion: HubSuggestion): Card {
  const card: Card = {
    id: suggestion.id,
    category: suggestion.category,
    type: suggestion.type,
    context: suggestion.context,
    anchor: suggestion.anchor,
    justification: suggestion.justification,
    status: 'pending'
  }
  if (suggestion.type === 'track-change') card.proposed = suggestion.suggestedText
  return card
}

/** Locates the cards in `text`: the located ones stay as they are with their mark, the rest become not applied. */
function place(cards: Card[], text: string): { cards: Card[]; marks: Mark[] } {
  const outcomes = locateInNote(text, cards.map((card) => ({ context: card.context, anchor: card.anchor, type: card.type, suggestedText: card.proposed })))
  const marks: Mark[] = []
  const placed = cards.map((card, index): Card => {
    const outcome = outcomes[index]
    if (!outcome || !outcome.placed) {
      const { original: _original, ...rest } = card
      return { ...rest, status: 'not-applied', failure: { reason: outcome?.reason ?? 'not-found', message: outcome?.message ?? '' } }
    }
    marks.push({ id: card.id, from: outcome.from, to: outcome.to })
    return { ...card, original: text.slice(outcome.from, outcome.to) }
  })
  return { cards: placed, marks }
}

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

function withCard(review: Review, id: string, change: (card: Card) => Card): Review {
  return { documentId: review.documentId, cards: review.cards.map((card) => (card.id === id && card.status === 'pending' ? change(card) : card)) }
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

/** Rejects a card, or dismisses a comment: the text is not touched. */
export function rejectCard(review: Review, id: string): Review {
  return withCard(review, id, (card) => ({ ...card, status: 'rejected' }))
}
