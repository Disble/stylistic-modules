import { splitIntoChunks } from '@stylistic/core'
import type { HubAnalysis } from '@stylistic/hub-client'
import {
  EMPTY_DOCUMENT_MESSAGE,
  HUB_NOT_READY_MESSAGE,
  buildPollFailedMessage,
  buildStartFailedMessage
} from '@stylistic/design'
import { analysisTextOf } from '../noteText/noteText'
import { detailOf, follow } from './analysis.helpers'
import type { AnalysisDeps, AnalysisInput, AnalysisResult } from './analysis.types'

/** Checks the hub, sends the note's text, follows the analysis to its end and returns its suggestions. */
export async function analyseNote(deps: AnalysisDeps, input: AnalysisInput): Promise<AnalysisResult> {
  const chunks = splitIntoChunks(analysisTextOf(input.text).analysis.text).map((piece, index) => ({ id: String(index), text: piece.text }))
  if (chunks.length === 0) return { ok: false, message: EMPTY_DOCUMENT_MESSAGE }

  const readiness = await deps.hub.status()
  if (!readiness.ready) return { ok: false, message: readiness.reason || HUB_NOT_READY_MESSAGE }

  let analysis: HubAnalysis
  try {
    analysis = await deps.hub.start(input.documentId, { genre: input.genre, chunks, ...(input.title ? { title: input.title } : {}) })
  } catch (error) {
    return { ok: false, message: buildStartFailedMessage(detailOf(error)), retry: { kind: 'analysis' } }
  }
  return follow(deps, analysis)
}

/** Asks the hub again for an analysis whose reading failed, without sending the text again. */
export async function resumeAnalysis(deps: AnalysisDeps, analysisId: string): Promise<AnalysisResult> {
  try {
    return await follow(deps, await deps.hub.poll(analysisId))
  } catch (error) {
    return { ok: false, message: buildPollFailedMessage(detailOf(error)), retry: { kind: 'query', analysisId } }
  }
}
