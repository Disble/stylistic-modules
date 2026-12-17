/** The accessible label of the icon of each card that was resolved or failed. */
export const STATUS_ICON_LABELS = {
  accepted: 'Sugerencia aceptada',
  rejected: 'Sugerencia rechazada',
  failed: 'Sugerencia fallida',
  notFound: 'Sugerencia no encontrada en el documento'
} as const

/** The word shown for each severity. */
export const SEVERITY_LABELS = {
  high: 'alta',
  medium: 'media',
  low: 'baja'
} as const

/** The badge of a card that only comments. */
export const COMMENT_BADGE_LABEL = 'comentario'

/** The accessible name of the click area that takes the author to the suggestion in the document. */
export const NAVIGATE_ARIA_LABEL = 'Ir a la sugerencia en el documento'

/** The button of a card whose suggestion did not reach the document: its label and accessible name. */
export const DISCARD_COPY = {
  label: 'Descartar',
  ariaLabel: 'Descartar sugerencia no aplicada'
} as const

/** The optional feedback box: its accessible name and placeholder. */
export const FEEDBACK_COPY = {
  ariaLabel: 'Comentario de feedback',
  placeholder: 'Comentario opcional...'
} as const

/** The labels of the accept and reject buttons of a card that suggests a change. */
export const SUGGESTION_ACTION_COPY = {
  accept: 'Aceptar',
  reject: 'Rechazar',
  acceptAriaLabel: 'Aceptar sugerencia',
  rejectAriaLabel: 'Rechazar sugerencia'
} as const

/** The labels of the buttons of a card that only comments. */
export const COMMENT_ACTION_COPY = {
  accept: 'Entendido',
  reject: 'Ignorar',
  acceptAriaLabel: 'Marcar comentario como entendido',
  rejectAriaLabel: 'Ignorar comentario'
} as const

/** The accessible name of the feedback toggle, by whether the box is open. */
export const FEEDBACK_TOGGLE_ARIA_LABELS = {
  open: 'Cerrar feedback',
  closed: 'Dejar feedback'
} as const

/** The line shown while Word has not confirmed the resolution. */
export const CONFIRMING_LABEL = 'Confirmando en Word…'

/** The note on a card whose suggestion could not be located in the document. */
export const NAVIGATION_NOTE = '(no se pudo ubicar la sugerencia de forma segura)'

/** The note on a card the author resolved in Word. */
export const RESOLVED_OUTSIDE_NOTE = 'Resuelta fuera de Stylistic.'
