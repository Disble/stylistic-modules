import type { AnalysisText, Span } from '../analysisText/analysisText.types'
import type { AddressableSuggestion, AddressOutcome } from './address.types'
import { findAnchorSpan, paragraphIndexOf, conflictsWith } from './address.helpers'
import { UNSUPPORTED_PARAGRAPH_EDIT_MESSAGE, CONFLICT_MESSAGE } from './address.constants'

/**
 * Places each suggestion at one exact span of one paragraph's own text, or refuses it; the outcomes
 * come in the order of the suggestions. Suggestions are judged in the order received and a conflict
 * is decided only against suggestions already placed.
 */
export function addressText(analysis: AnalysisText, suggestions: ReadonlyArray<AddressableSuggestion>): AddressOutcome[] {
  const outcomes: AddressOutcome[] = []
  const taken: Span[] = []

  for (let i = 0; i < suggestions.length; i++) {
    const found = findAnchorSpan(suggestions[i] as AddressableSuggestion, analysis.text)
    if ('reason' in found) {
      const refused: AddressOutcome = { placed: false, reason: found.reason, message: found.message }
      if (found.stage) {
        refused.stage = found.stage
      }
      outcomes.push(refused)
      continue
    }
    const paragraph = paragraphIndexOf(analysis.paragraphs, found)
    if (paragraph < 0) {
      outcomes.push({ placed: false, reason: 'unsupported-paragraph-edit', message: UNSUPPORTED_PARAGRAPH_EDIT_MESSAGE })
      continue
    }
    if (conflictsWith(taken, found)) {
      outcomes.push({ placed: false, reason: 'conflict', message: CONFLICT_MESSAGE })
      continue
    }
    taken.push(found)
    outcomes.push({ placed: true, span: found, paragraph: paragraph })
  }

  return outcomes
}
