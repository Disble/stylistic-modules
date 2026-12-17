import { splitIntoChunks } from '@stylistic/core'
import type { HubAnalysis } from '@stylistic/hub-client'
import {
  EMPTY_DOCUMENT_MESSAGE,
  HUB_NOT_READY_MESSAGE,
  UNKNOWN_CAUSE,
  UNKNOWN_ERROR_TEXT,
  buildPollFailedMessage,
  buildStartFailedMessage,
  describeChunkFailure,
  describeNoSuggestionsReason
} from '@stylistic/design'
import { analysisTextOf } from '../noteText/noteText'
import { POLL_INTERVAL_MS } from './analysis.constants'
import type { AnalysisDeps, AnalysisInput, AnalysisResult } from './analysis.types'

function detailOf(error: unknown): string {
  return (error instanceof Error && error.message.trim()) || UNKNOWN_ERROR_TEXT
}

/** The cause of each failed chunk, with its position when there are several. */
function failuresOf(analysis: HubAnalysis): string[] {
  return analysis.chunks
    .filter((chunk) => chunk.status === 'failed')
    .map((chunk) => describeChunkFailure(parseInt(chunk.id, 10) + 1, chunk.error ?? UNKNOWN_CAUSE, analysis.chunks.length))
}

/** Checks the hub, sends the note's text, follows the analysis to its end and returns its suggestions. */
export async function analyseNote(deps: AnalysisDeps, input: AnalysisInput): Promise<AnalysisResult> {
  const chunks = splitIntoChunks(analysisTextOf(input.text).analysis.text).map((piece, index) => ({ id: String(index), text: piece.text }))
  if (chunks.length === 0) return { ok: false, message: EMPTY_DOCUMENT_MESSAGE }

  const readiness = await deps.hub.status()
  if (!readiness.ready) return { ok: false, message: readiness.reason || HUB_NOT_READY_MESSAGE }

  let analysis: HubAnalysis
  try {
    analysis = await deps.hub.start(input.documentId, { genre: input.genre, chunks })
  } catch (error) {
    return { ok: false, message: buildStartFailedMessage(detailOf(error)) }
  }
  try {
    while (analysis.status === 'running') {
      await deps.wait(POLL_INTERVAL_MS)
      analysis = await deps.hub.poll(analysis.id)
    }
  } catch (error) {
    return { ok: false, message: buildPollFailedMessage(detailOf(error)) }
  }

  const ordered = analysis.chunks.slice().sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10))
  const suggestions = ordered.flatMap((chunk) => chunk.suggestions)
  const failures = failuresOf(analysis)
  return suggestions.length === 0 || failures.length > 0 ? { ok: true, suggestions, notice: describeNoSuggestionsReason(failures) } : { ok: true, suggestions }
}
