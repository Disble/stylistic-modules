import type { ProposalOrigin } from '@stylistic/core'
import { startReview, startSelectionReview } from '../review/review'
import type { Card, Placement, Review, Selection } from '../review/review.types'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { CONFLICT_UPDATE_MESSAGE } from './session.constants'
import type { NoteHandle } from './session.types'

/** Whether card `id` of the review was accepted. */
export function isAccepted(review: Review, id: string): boolean {
  return review.cards.some((card) => card.id === id && card.status === 'accepted')
}

/** What the editor reads where the mark of card `id` sits now; undefined when the note is not shown or the mark is gone. */
export function markedText(note: NoteHandle | undefined, id: string): { range: { from: number; to: number }; text: string } | undefined {
  const range = note?.markRange(id)
  return note && range ? { range, text: note.text().slice(range.from, range.to) } : undefined
}

/** Writes the replacement over the marked range, when there is one, and takes the mark off the editor. */
export function settleMark(note: NoteHandle | undefined, marked: ReturnType<typeof markedText>, id: string, replacement: string | undefined): void {
  if (note && marked && replacement !== undefined) note.replace(marked.range.from, marked.range.to, replacement)
  note?.removeMark(id)
}

/** The review of the note's text, or of the selection when the analysis covered one, with the cards outside it kept. */
export function placeSuggestions(documentId: string, suggestions: ReadonlyArray<HubSuggestion>, note: NoteHandle, selection: Selection | undefined, kept: Parameters<typeof startSelectionReview>[3]): Placement {
  return selection ? startSelectionReview(documentId, suggestions, selection, kept) : startReview(documentId, suggestions, note.text())
}

/** The proposal to report with a resolution when it is not the initial one. */
export function proposalOf(card: Card | undefined): { text: string; origin: ProposalOrigin } | undefined {
  if (!card || card.type !== 'track-change' || card.initialText === undefined) return undefined
  const text = card.proposed ?? ''
  if (text === card.initialText) return undefined
  return { text, origin: card.origin ?? 'author' }
}

/** The text the note has at a conflicting mark, when it is one of the proposals the card knows. */
export function conflictTextOf(text: string, from: string, to: string, initialText?: string): string | undefined {
  return text === from || text === to || (initialText !== undefined && text === initialText) ? text : undefined
}

/** Whether a track-change card's mark no longer covers its original text. */
export function markConflict(card: Card, marked: ReturnType<typeof markedText>): boolean {
  return card.type === 'track-change' && (card.original === undefined || marked === undefined || marked.text !== card.original)
}

/** A structural conflict that shared UI keeps pending and actionable, without adopting any text. */
export function conflictError(): Error {
  return Object.assign(new Error(CONFLICT_UPDATE_MESSAGE), { status: 'conflict' })
}
