/** The idle screen: its title and what it asks the author to do. */
export const IDLE_HERO_COPY = {
  title: 'Listo para revisar tu texto',
  subtitle: 'Analiza el documento completo o selecciona un fragmento para empezar.'
} as const

/** The call to action that starts an analysis, and its label while it works. */
export const ANALYZE_BUTTON_COPY = {
  label: 'Analizar y sugerir',
  loadingLabel: 'Analizando...'
} as const

/** What the error screen says, and how it offers to retry, when the result could not be fetched or the analysis failed. */
export const ANALYSIS_ERROR_COPY = {
  retryQuery: {
    title: 'No pudimos recuperar el resultado',
    guidance: 'Reintentá la consulta del mismo run sin reenviar el texto al backend.',
    actionLabel: 'Reintentar consulta'
  },
  retryAnalysis: {
    title: 'El análisis no pudo completarse',
    guidance: 'Reintentá el análisis completo para volver a enviar la petición al backend.',
    actionLabel: 'Reintentar análisis'
  }
} as const

/** The label of the placeholder shown while the remembered review is read. */
export const RESTORING_LABEL = 'Cargando la revisión guardada en el documento'
