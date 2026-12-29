import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import type { InquiryPanel } from '../inquiry/inquiry.types'

/**
 * A card's questions and the suggestion they are about. The flow keeps the same suggestion object for a whole review
 * and a new review brings new ones, so the object itself, not its id, tells whose questions they are.
 */
export interface InquiryEntry {
  suggestion: Suggestion
  panel: InquiryPanel
}

/** What the pane remembers of the editorial questions. */
export interface InquiryState {
  /** The hub answers questions for this pane. */
  available: boolean
  /** One per card asked about in the review on screen. */
  entries: InquiryEntry[]
  open: InquiryEntry | undefined
  /** Where the list was when the panel opened. */
  listScroll: number
}
