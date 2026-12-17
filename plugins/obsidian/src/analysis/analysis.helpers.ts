import type { HubAnalysis } from '@stylistic/hub-client'
import { ANALYSIS_CANCELLED_MESSAGE, UNKNOWN_CAUSE, UNKNOWN_ERROR_TEXT, buildCancelFailedMessage, buildPollFailedMessage, describeChunkFailure, describeNoSuggestionsReason } from '@stylistic/design'
import { POLL_INTERVAL_MS } from './analysis.constants'
import type { AnalysisDeps, AnalysisResult } from './analysis.types'

/** The readable detail of a thrown error, or the generic text when it says nothing. */
export function detailOf(error: unknown): string {
  return (error instanceof Error && error.message.trim()) || UNKNOWN_ERROR_TEXT
}

/** The cause of each failed chunk, with its position when there are several. */
export function failuresOf(analysis: HubAnalysis): string[] {
  return analysis.chunks
    .filter((chunk) => chunk.status === 'failed')
    .map((chunk) => describeChunkFailure(parseInt(chunk.id, 10) + 1, chunk.error ?? UNKNOWN_CAUSE, analysis.chunks.length))
}

/** Reads the analysis until it ends and turns it into the suggestions, or into a failure that can be retried. */
export async function follow(deps: AnalysisDeps, started: HubAnalysis): Promise<AnalysisResult> {
  let analysis = started
  try {
    while (analysis.status === 'running') {
      if (deps.cancelled()) return await cancelAnalysis(deps, analysis.id)
      await deps.wait(POLL_INTERVAL_MS)
      analysis = await deps.hub.poll(analysis.id)
    }
  } catch (error) {
    return { ok: false, message: buildPollFailedMessage(detailOf(error)), retry: { kind: 'query', analysisId: analysis.id } }
  }

  const ordered = analysis.chunks.slice().sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10))
  const suggestions = ordered.flatMap((chunk) => chunk.suggestions)
  const failures = failuresOf(analysis)
  if (suggestions.length === 0 && failures.length > 0) return { ok: false, message: describeNoSuggestionsReason(failures), retry: { kind: 'analysis' } }
  return suggestions.length === 0 || failures.length > 0 ? { ok: true, suggestions, notice: describeNoSuggestionsReason(failures) } : { ok: true, suggestions }
}

/** Tells the hub to cancel the analysis and says how it went. */
async function cancelAnalysis(deps: AnalysisDeps, analysisId: string): Promise<AnalysisResult> {
  try {
    await deps.hub.cancel(analysisId)
    return { ok: false, message: ANALYSIS_CANCELLED_MESSAGE }
  } catch (error) {
    return { ok: false, message: buildCancelFailedMessage(detailOf(error)) }
  }
}
