import type { HubChunk } from '../hubWire/hubWire.types'
import type { Suggestion } from '../suggestion/suggestion.types'
import { byIndex } from './analysis.helpers'
import { describeChunkFailure, UNKNOWN_CAUSE, UNSERIALIZABLE_ERROR_MESSAGE, WORD_ERROR_MESSAGES } from '@stylistic/design'

export { describeNoSuggestionsReason } from '@stylistic/design'

/** Every suggestion of an analysis, in chunk order (collectAnalysisSuggestions). */
export function collectSuggestions(chunks: HubChunk[]): Suggestion[] {
  const out: Suggestion[] = []
  const sorted = byIndex(chunks)
  for (let c = 0; c < sorted.length; c++) {
    const suggestions = (sorted[c] as HubChunk).suggestions
    for (let s = 0; s < suggestions.length; s++) out.push(suggestions[s] as Suggestion)
  }
  return out
}

/** The backend's cause for each failed chunk, prefixed with its position when there is more than one chunk (describeAnalysisFailures). */
export function describeFailures(chunks: HubChunk[]): string[] {
  const out: string[] = []
  const sorted = byIndex(chunks)
  for (let c = 0; c < sorted.length; c++) {
    const chunk = sorted[c] as HubChunk
    if (chunk.status !== 'failed') continue
    const cause = chunk.error !== undefined && chunk.error !== null ? chunk.error : UNKNOWN_CAUSE
    out.push(describeChunkFailure(parseInt(chunk.id, 10) + 1, cause, chunks.length))
  }
  return out
}

/** What the pane shows for an error thrown by Word or the hub client (toTaskpaneUserMessage). */
export function userMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    if (typeof error === 'string') return error
    try {
      return JSON.stringify(error)
    } catch {
      return UNSERIALIZABLE_ERROR_MESSAGE
    }
  }
  switch ((error as Error & { code?: string }).code) {
    case 'AccessDenied':
      return WORD_ERROR_MESSAGES.AccessDenied
    case 'InvalidArgument':
      return WORD_ERROR_MESSAGES.InvalidArgument
    case 'ItemNotFound':
      return WORD_ERROR_MESSAGES.ItemNotFound
    default:
      return error.message
  }
}