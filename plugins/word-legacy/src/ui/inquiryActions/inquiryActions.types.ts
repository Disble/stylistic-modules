import type { InquiryAvailability, InquiryModel, InquirySession } from '@stylistic/core'
import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import type { InquiryPanel } from '../inquiry/inquiry.types'

/**
 * A card's questions and the suggestion they are about. The flow keeps the same suggestion object for a whole review
 * and a new review brings new ones, so the object itself, not its id, tells whose questions they are.
 */
export interface InquiryEntry {
  suggestion: Suggestion
  session: InquirySession
  panel: InquiryPanel
  /** Signature of what the panel last drew, to rebuild it when the card proposal changes. */
  renderedKey?: string
}

/** What the pane remembers of the editorial questions. */
export interface InquiryState {
  /** The hub answers questions for this pane. */
  available: boolean
  /** The hub announced progress for the questions of this pane. */
  progress: boolean
  /** The hub announced structured alternatives for the questions of this pane. */
  alternatives: boolean
  /** The hub announces the current proposal in follow-ups and accepts it in feedback. */
  proposalText: boolean
  /** The models the hub offers, the usual one first, when it announced any. */
  models?: readonly InquiryModel[]
  /** The model the hub usually uses. */
  defaultModel?: string | null
  /** The latest availability check; the answer of any earlier one is ignored. */
  check?: Promise<InquiryAvailability>
  /** Whether that latest check has not answered yet. */
  checking?: boolean
  /** One per card asked about in the review on screen. */
  entries: InquiryEntry[]
  open: InquiryEntry | undefined
  /** Where the list was when the panel opened. */
  listScroll: number
}
