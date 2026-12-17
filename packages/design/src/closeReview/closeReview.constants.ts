/** The dialog that asks whether to close the review. `label` is also the name of the button that opens it. */
export const CLOSE_REVIEW_COPY = {
  title: '¿Cerrar la revisión?',
  erases: 'Se borra el historial de tarjetas de este documento y el panel vuelve a empezar.',
  keeps: 'Tu texto, los cambios marcados y los comentarios de Word no se tocan.',
  cancel: 'Cancelar',
  label: 'Cerrar revisión'
} as const

/** What the footer says once every card of the review is settled. */
export const REVIEW_FINISHED_LABEL = 'Revisión terminada'

/** What the idle screen says after the author closed the review. */
export const REVIEW_CLOSED_MESSAGE = 'Revisión cerrada.'

/** The toast shown when a new analysis replaces the settled cards of an earlier review. */
export const NEW_REVIEW_MESSAGE = 'Empezó una revisión nueva. La anterior se cerró y su historial ya no se guarda.'
