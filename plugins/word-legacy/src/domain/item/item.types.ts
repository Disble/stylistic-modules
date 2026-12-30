import type { Suggestion } from '../suggestion/suggestion.types'
import type { Target } from '../target/target.types'
import type { ProposalOrigin } from '@stylistic/core'

/** Where one suggestion stands in the review. */
type ItemStatus = 'pending' | 'marked' | 'failed' | 'accepted' | 'rejected' | 'closed'

/** One card of the review: a suggestion, where it went in the document and how it ended. */
export interface Item {
  suggestion: Suggestion
  status: ItemStatus
  /** Why it failed: an addressing reason, `paragraph-changed`, or what `apply` rejected with (see domain/failure). */
  reason?: string
  /** The failure's own message, shown when the reason has no fixed text. */
  message?: string
  /** Whether a not-found was a missing context or a missing anchor. */
  stage?: 'context' | 'anchor'
  target?: Target
  tag: string
  /** Proposal before the first update, until the initial proposal is restored. */
  initialText?: string
  /** Where the current proposal came from. */
  origin?: ProposalOrigin
  /** One-time notice from recovery, never persisted in the ledger. */
  updateNotice?: string
}
