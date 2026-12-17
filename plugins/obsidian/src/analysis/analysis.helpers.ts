import type { HubAnalysis } from '@stylistic/hub-client'
import { UNKNOWN_CAUSE, UNKNOWN_ERROR_TEXT, describeChunkFailure } from '@stylistic/design'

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
