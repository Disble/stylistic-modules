import { addressText } from '@stylistic/core'
import type { AnalysisText } from '@stylistic/core'
import type { Suggestion } from '../suggestion/suggestion.types'
import type { AddressingResult, Placement, Failure } from './address.types'
import { placementOf } from './address.helpers'

/**
 * Places each suggestion at one exact span of one paragraph's own text, or refuses it (the rules are the
 * shared ones), and counts where the target sits among its paragraph's hits of the same text.
 */
export function addressSuggestions(analysis: AnalysisText, suggestions: Suggestion[]): AddressingResult {
  const outcomes = addressText(analysis, suggestions)
  const placed: Placement[] = []
  const failures: Failure[] = []
  for (let i = 0; i < suggestions.length; i++) {
    const suggestion = suggestions[i] as Suggestion
    const outcome = outcomes[i]
    if (!outcome) {
      continue
    }
    if (outcome.placed) {
      placed.push(placementOf(analysis, suggestion, outcome.span, outcome.paragraph))
      continue
    }
    const failure: Failure = { suggestionId: suggestion.id, reason: outcome.reason, message: outcome.message }
    if (outcome.stage) {
      failure.stage = outcome.stage
    }
    failures.push(failure)
  }
  return { placed: placed, failures: failures }
}
