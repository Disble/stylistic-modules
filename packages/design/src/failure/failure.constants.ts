/** Said when the paragraph changed between the analysis and the marking. */
export const PARAGRAPH_CHANGED_MESSAGE = 'El párrafo cambió. Vuelve a analizarlo.'

/** Said when applying a suggestion failed without a message. */
export const UNKNOWN_APPLY_MESSAGE = 'Error desconocido al aplicar sugerencia'

/** Said when resolving a suggestion failed without a message. */
export const UNKNOWN_RESOLVE_MESSAGE = 'Error desconocido al resolver sugerencia'

/** The note on a card whose resolution did not go through. */
export const RESOLUTION_NOTES = {
  applyFailed: '(aplicación falló)',
  resolveFailed: '(no se pudo resolver; reintentá)'
} as const
