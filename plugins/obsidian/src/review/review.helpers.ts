import { DEFAULT_SEVERITY } from './review.constants'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { locateInNote } from '../noteText/noteText'
import type { Card, Mark, Review } from './review.types'

/** The pending card of a hub suggestion. */
export function toCard(suggestion: HubSuggestion): Card {
  const card: Card = {
    id: suggestion.id,
    category: suggestion.category,
    type: suggestion.type,
    context: suggestion.context,
    anchor: suggestion.anchor,
    justification: suggestion.justification,
    severity: suggestion.severity,
    status: 'pending'
  }
  if (suggestion.type === 'track-change') card.proposed = suggestion.suggestedText
  return card
}

/** The card's severity, or the default for a card saved without one. */
export function severityOf(card: Card): Mark['severity'] {
  return card.severity ?? DEFAULT_SEVERITY
}

/**
 * Locates the cards in `text`: the located ones stay as they are with their mark, the rest become not applied.
 * `offset` is where `text` starts in the note, so the marks are in the note's offsets.
 */
export function place(cards: Card[], text: string, offset = 0): { cards: Card[]; marks: Mark[] } {
  const outcomes = locateInNote(text, cards.map((card) => ({ context: card.context, anchor: card.anchor, type: card.type, suggestedText: card.proposed })))
  const marks: Mark[] = []
  const placed = cards.map((card, index): Card => {
    const outcome = outcomes[index]
    if (!outcome || !outcome.placed) {
      const rest = { ...card }
      delete rest.original
      return { ...rest, status: 'not-applied', failure: { reason: outcome?.reason ?? 'not-found', message: outcome?.message ?? '', ...(outcome?.stage ? { stage: outcome.stage } : {}) } }
    }
    marks.push({ id: card.id, from: offset + outcome.from, to: offset + outcome.to, severity: severityOf(card) })
    return { ...card, original: text.slice(outcome.from, outcome.to) }
  })
  return { cards: placed, marks }
}

/** Applies `change` to the pending card `id`; every other card stays. */
export function withCard(review: Review, id: string, change: (card: Card) => Card): Review {
  return { documentId: review.documentId, cards: review.cards.map((card) => (card.id === id && card.status === 'pending' ? change(card) : card)) }
}
