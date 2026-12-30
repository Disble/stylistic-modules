import type { ProposalOrigin } from '@stylistic/core'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import { place, toCard, withCard } from './review.helpers'
import type { Acceptance, Card, Discarded, KeptCard, Placement, RemovedCard, Review, Selection } from './review.types'

/** A new review of `text` from the hub's suggestions: it replaces any earlier review of the note. */
export function startReview(documentId: string, suggestions: ReadonlyArray<HubSuggestion>, text: string): Placement {
  const { cards, marks } = place(suggestions.map(toCard), text)
  return { review: { documentId, cards }, marks }
}

/**
 * A new review of a selection: the suggestions are located in the selected text and marked at the note's offsets.
 * `kept` are earlier cards outside the selection, with the range of their mark; they stay first, as they were.
 */
export function startSelectionReview(documentId: string, suggestions: ReadonlyArray<HubSuggestion>, selection: Selection, kept: ReadonlyArray<KeptCard>): Placement {
  const { cards, marks } = place(suggestions.map(toCard), selection.text, selection.from)
  const keptMarks = kept.map(({ card, range }) => ({ id: card.id, from: range.from, to: range.to }))
  return { review: { documentId, cards: [...kept.map(({ card }) => card), ...cards] }, marks: [...keptMarks, ...marks] }
}

/** The pending cards of `review` whose mark (found by `rangeOf`) lies outside the selection: the ones a selection analysis leaves as they are. */
export function keptOutside(review: Review | undefined, rangeOf: (id: string) => { from: number; to: number } | undefined, selection: Selection): KeptCard[] {
  const end = selection.from + selection.text.length
  return (review?.cards ?? []).flatMap((card) => {
    const range = card.status === 'pending' ? rangeOf(card.id) : undefined
    return range && (range.to <= selection.from || range.from >= end) ? [{ card, range }] : []
  })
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
  if (!card) return { review }
  if (card.type === 'comment-only') return { review: withCard(review, id, (found) => ({ ...found, status: 'accepted' })) }
  if (card.proposed === undefined) return { review }
  if (rangeText !== undefined && rangeText === card.original) {
    return { review: withCard(review, id, (found) => ({ ...found, status: 'accepted' })), replacement: card.proposed }
  }
  return { review: withCard(review, id, (found) => ({ ...found, status: 'not-applied', failure: { reason: 'text-changed', message: PARAGRAPH_CHANGED_MESSAGE } })) }
}

/** Removes the cards of `ids` that were not applied and says where each one was; any other card stays. */
export function discardCards(review: Review, ids: ReadonlyArray<string>): Discarded {
  const wanted = new Set(ids)
  const removed = review.cards.flatMap((card, index) => (wanted.has(card.id) && card.status === 'not-applied' ? [{ card, index }] : []))
  if (removed.length === 0) return { review, removed }
  const gone = new Set(removed.map(({ card }) => card.id))
  return { review: { documentId: review.documentId, cards: review.cards.filter((card) => !gone.has(card.id)) }, removed }
}

/** Puts discarded cards back where they were; a card that is already in the review is not repeated. */
export function restoreCards(review: Review, removed: ReadonlyArray<RemovedCard>): Review {
  const cards = review.cards.slice()
  for (const { card, index } of removed) {
    if (!cards.some((found) => found.id === card.id)) cards.splice(Math.min(index, cards.length), 0, card)
  }
  return { documentId: review.documentId, cards }
}

/** Rejects a card, or dismisses a comment: the text is not touched. */
export function rejectCard(review: Review, id: string): Review {
  return withCard(review, id, (card) => ({ ...card, status: 'rejected' }))
}

/** Records an update before the note changes: checkpoint, initial proposal on first change and origin. */
export function startUpdate(review: Review, id: string, from: string, to: string, origin: ProposalOrigin): Review {
  return withCard(review, id, (card) => ({
    ...card,
    update: { from, to },
    initialText: card.initialText ?? from,
    origin
  }))
}

/** Removes the checkpoint once the card shows the new proposal. */
export function finishUpdate(review: Review, id: string): Review {
  return withCard(review, id, (card) => {
    if (!card.update) return card
    const to = card.update.to
    const changed: Card = { ...card, proposed: to }
    delete changed.update
    if (changed.initialText !== undefined && to === changed.initialText) {
      delete changed.initialText
      delete changed.origin
    }
    return changed
  })
}

/** Removes the checkpoint once the card shows the previous proposal again. */
export function undoUpdate(review: Review, id: string): Review {
  return withCard(review, id, (card) => {
    if (!card.update) return card
    const from = card.update.from
    const changed: Card = { ...card, proposed: from }
    delete changed.update
    if (changed.initialText !== undefined && from === changed.initialText) {
      delete changed.initialText
      delete changed.origin
    }
    return changed
  })
}
