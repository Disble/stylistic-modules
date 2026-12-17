import { CONFLICT_MESSAGE, AMBIGUOUS_MESSAGE, UNSUPPORTED_PARAGRAPH_EDIT_MESSAGE } from '@stylistic/core'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'

/** The fixed detail line of the main add-in's failed card, per reason (ResultSuggestionCard.constants). */
export const REASON_TEXT: { [reason: string]: string } = {
  'paragraph-changed': PARAGRAPH_CHANGED_MESSAGE,
  conflict: CONFLICT_MESSAGE,
  ambiguous: AMBIGUOUS_MESSAGE,
  'unsupported-paragraph-edit': UNSUPPORTED_PARAGRAPH_EDIT_MESSAGE
}
