/** Said when the document changed under a proposal and nothing was written. */
export const CONFLICT_UPDATE_MESSAGE = 'El texto cambió en el documento. No se modificó nada.'
/** Said when Word did not accept the new proposal. */
export const FAILED_UPDATE_MESSAGE = 'No se pudo cambiar la propuesta. La sugerencia sigue como estaba.'
/** The card's action that opens the proposal field. */
export const EDIT_PROPOSAL_LABEL = 'Editar'
/** The alternative's action that opens the card field with its text. */
export const USE_ALTERNATIVE_LABEL = 'Usar esta alternativa'
/** The label of the proposal field. */
export const PROPOSAL_FIELD_LABEL = 'Tu propuesta'
/** The save action of the proposal field. */
export const SAVE_PROPOSAL_LABEL = 'Guardar propuesta'
/** The cancel action of the proposal field. */
export const CANCEL_EDIT_LABEL = 'Cancelar'
/** The visible action that puts the initial proposal back. */
export const RESTORE_PROPOSAL_LABEL = 'Restaurar'
/** The accessible name of the restore action. */
export const RESTORE_PROPOSAL_ARIA_LABEL = 'Restaurar propuesta inicial'
/** Prefix of the line that shows the initial proposal. */
export const INITIAL_PROPOSAL_PREFIX = 'Propuesta inicial: '
/** Said under an empty proposal field. */
export const BLANK_PROPOSAL_MESSAGE = 'Escribe un texto para poder guardarlo.'
/** Announced after saving a different proposal. */
export const SAVED_PROPOSAL_ANNOUNCEMENT = 'Propuesta guardada. La sugerencia sigue pendiente.'
/** Announced after restoring the initial proposal. */
export const RESTORED_PROPOSAL_ANNOUNCEMENT = 'Propuesta inicial restaurada. La sugerencia sigue pendiente.'
/** Announced after cancelling the field. */
export const CANCELLED_EDIT_ANNOUNCEMENT = 'Edición cancelada. Se conserva la propuesta anterior.'
/** The note under the alternatives when the card can take one. */
export const ALTERNATIVE_NOTE = 'Se abre en la tarjeta para que la revises. El documento no cambia hasta que aceptes.'
/** Said on a card whose change Word tracked itself, so the pane cannot change it. */
export const TRACKED_EDIT_NOTE = 'No se puede cambiar esta propuesta porque el cambio lo hizo Word con el control de cambios activado.'
