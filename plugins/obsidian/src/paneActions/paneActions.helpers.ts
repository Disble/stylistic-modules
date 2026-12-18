import { UserCorrectionPreferencesError } from '@stylistic/ui'
import type { SuggestionResolutionMediatorResult } from '@stylistic/ui'
import type { Card } from '../review/review.types'

/** The answer a card gets for an accept or reject: what became of it in the note's review, without anything Word-only. */
export function resolutionOf(card: Card | undefined, action: 'accept' | 'reject'): SuggestionResolutionMediatorResult {
  const status = card?.status === 'accepted' ? 'accepted' : card?.status === 'rejected' ? 'rejected' : 'error'
  return {
    status,
    trackedChangesAffected: 0,
    commentDeleted: false,
    pendingAfter: { pendingStylisticArtifacts: 0, hasPendingStylisticArtifacts: false, trackChangesActive: false },
    documentState: 'idle',
    feedbackStatus: 'skipped',
    taskpaneState: { documentState: 'idle', showDisableTrackChangesCta: false, showCleanupSection: false },
    ...(status === 'error' ? { error: card?.failure?.message ?? `No se pudo ${action === 'accept' ? 'aceptar' : 'rechazar'} la sugerencia.` } : {})
  }
}

/** The failure the pane's settings page words, from what the hub answered (or from nothing answering). */
export function preferencesErrorOf(error: unknown): UserCorrectionPreferencesError {
  if (error instanceof UserCorrectionPreferencesError) return error
  const status = (error as { status?: number } | undefined)?.status
  if (status === 401) return new UserCorrectionPreferencesError('unauthenticated')
  if (status === 400) return new UserCorrectionPreferencesError('invalid-request')
  return new UserCorrectionPreferencesError(status === undefined ? 'network' : 'unknown')
}
