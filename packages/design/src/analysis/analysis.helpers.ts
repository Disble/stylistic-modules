import { NO_SUGGESTIONS_MESSAGE } from './analysis.constants'

/** The backend's cause for one failed chunk, prefixed with its position when the analysis has more than one chunk. */
export function describeChunkFailure(chunkNumber: number, cause: string, chunkCount: number): string {
  return chunkCount > 1 ? 'Fragmento ' + chunkNumber + ': ' + cause : cause
}

/** Explains why an analysis produced no suggestions. */
export function describeNoSuggestionsReason(failures: string[]): string {
  return failures.length > 0 ? 'El análisis falló: ' + failures.join(' · ') : NO_SUGGESTIONS_MESSAGE
}

/** Said when starting the analysis failed. */
export function buildStartFailedMessage(detail: string): string {
  return 'No se pudo iniciar el análisis: ' + detail
}

/** Said when cancelling the analysis failed. */
export function buildCancelFailedMessage(detail: string): string {
  return 'No se pudo cancelar el análisis: ' + detail
}

/** Said when asking the hub for the analysis failed. */
export function buildPollFailedMessage(detail: string): string {
  return 'La consulta del análisis falló localmente: ' + detail + '. Reintentá la consulta.'
}

/** Said when asking again failed too. */
export function buildRetryFailedMessage(detail: string): string {
  return 'La consulta volvió a fallar localmente: ' + detail + '. Puedes reintentar otra vez.'
}
