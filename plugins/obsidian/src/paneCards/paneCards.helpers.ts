import { severityOf } from '../review/review.helpers'
import { KNOWN_CATEGORIES } from '@stylistic/core'
import type { LedgerEntry, ResultsPanelCardState, Suggestion, SuggestionApplicationFailureReason } from '@stylistic/ui'
import type { Card } from '../review/review.types'
import { KNOWN_FAILURE_REASONS, TEXT_CHANGED_REASON } from './paneCards.constants'

/** The display name of a category, or the key when it is not a known one. */
function categoryLabel(key: string): string {
  return KNOWN_CATEGORIES.find((category) => category.key === key)?.label ?? key
}

/** The failure reason the shared card understands for the reason a note's card carries. */
function failureReasonOf(reason: string): SuggestionApplicationFailureReason {
  if (reason === TEXT_CHANGED_REASON) return 'paragraph-changed'
  return (KNOWN_FAILURE_REASONS as readonly string[]).includes(reason) ? (reason as SuggestionApplicationFailureReason) : 'command-error'
}

/** The suggestion the shared card shows for a card of the note: what the note read where it was located, else the anchor. */
export function suggestionOf(card: Card): Suggestion {
  return {
    id: card.id,
    context: card.context,
    anchor: card.original ?? card.anchor,
    ...(card.proposed === undefined ? {} : { suggestedText: card.proposed }),
    justification: card.justification,
    category: categoryLabel(card.category),
    severity: severityOf(card),
    type: card.type
  }
}

/** Where the card stands in the review, in the words of the shared ledger. */
export function reviewRecordOf(card: Card): LedgerEntry['review'] {
  if (card.status === 'accepted') return { kind: 'resolved', action: 'accept' }
  if (card.status === 'rejected') return { kind: 'resolved', action: 'reject' }
  if (card.status === 'pending') return { kind: 'pending' }
  return {
    kind: 'apply-failed',
    reason: failureReasonOf(card.failure?.reason ?? 'not-found'),
    message: card.failure?.message ?? '',
    ...(card.failure?.stage ? { stage: card.failure.stage } : {})
  }
}

/** What the pane shows for a card of the panel, in the words of the note's card status. */
export function statusInPanel(card: ResultsPanelCardState): Card['status'] | 'resolving' {
  if (card.isResolving) return 'resolving'
  if (card.isFailed) return 'not-applied'
  return card.state === 'accepted' || card.state === 'rejected' ? card.state : 'pending'
}
