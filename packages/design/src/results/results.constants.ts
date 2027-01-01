/** The heading of each group of cards. */
export const GROUP_TITLES = {
  active: 'Por revisar',
  processed: 'Revisadas',
  failed: 'No aplicadas'
} as const

/** Said when there are no suggestions. */
export const NO_RESULTS_MESSAGE = 'No hay sugerencias para mostrar.'

/** Said when the filter hides every suggestion. */
export const NO_RESULTS_IN_FILTER_MESSAGE = 'Sin sugerencias en este filtro.'

/** The visible label of each filter chip. */
export const CHIP_LABELS = {
  all: 'Todas',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
  accepted: 'Aceptadas',
  rejected: 'Rechazadas',
  failed: 'No aplicadas'
} as const

/** What a screen reader says for each filter chip, before its count. */
export const CHIP_ARIA_PREFIXES = {
  all: 'Mostrar todas las sugerencias',
  high: 'Mostrar sugerencias de severidad alta',
  medium: 'Mostrar sugerencias de severidad media',
  low: 'Mostrar sugerencias de severidad baja',
  accepted: 'Mostrar sugerencias aceptadas',
  rejected: 'Mostrar sugerencias rechazadas',
  failed: 'Mostrar sugerencias no aplicadas'
} as const

/** The visible label of the filter button that opens or closes the filter panel. */
export const FILTERS_BUTTON_LABEL = 'Filtros'

/** The two group labels of the open filter panel. */
export const FILTER_GROUP_LABELS = {
  categories: 'Categoría',
  states: 'Estado'
} as const

/** The label of the button that clears every chosen filter. */
export const CLEAR_FILTERS_LABEL = 'Limpiar filtros'

/** The label of the button in the empty result that clears the chosen filters. */
export const CLEAR_FILTER_LABEL = 'Quitar filtro'

/** What a removable active-filter chip announces it removes, before the filter label. */
export const REMOVE_FILTER_PREFIX = 'Quitar filtro: '

/** The visible label of each state filter chip. */
export const FILTER_STATE_LABELS = {
  accepted: CHIP_LABELS.accepted,
  rejected: CHIP_LABELS.rejected,
  failed: CHIP_LABELS.failed
} as const

/** The accessible name of the open filter panel. */
export const FILTER_PANEL_ARIA_LABEL = 'Opciones de filtro'

/** The accessible name of the active-filter row. */
export const ACTIVE_FILTERS_LABEL = 'Filtros activos'

/** The accessible label of the arrow that scrolls the active filters to the start. */
export const PREVIOUS_FILTERS_LABEL = 'Filtros activos anteriores'

/** The accessible label of the arrow that scrolls the active filters to the end. */
export const NEXT_FILTERS_LABEL = 'Más filtros activos'

/** The accessible label of the default Todas chip shown when no filter is chosen. */
export const DEFAULT_FILTER_CHIP_LABEL = 'Filtro por defecto: Todas'

/** The sentence every summary strip note starts with. */
export const STRIP_REVIEW_NOTE = 'Revísalos aquí o con el control de cambios de Word.'

/** The sentence about the style profile while the hub still updates it. */
export const STRIP_PROFILE_PENDING = 'Tu perfil de estilo se actualiza en segundo plano.'

/** The sentence about the style profile once it was updated or needed no update. */
export const STRIP_PROFILE_DONE = 'Tu perfil de estilo ya está al día.'

/** What the summary says first when the review covers a selection. */
export const SELECTION_SCOPE_PREFIX = 'Sobre selección — '

/** What the status bar appends when the analysis covered a selection. */
export const SELECTION_STATUS_SUFFIX = ' (selección)'

/** The status bar's message when no suggestion could be applied. */
export const NOTHING_APPLIED_MESSAGE = 'Ninguna sugerencia pudo aplicarse al documento actual.'

/** The label of the button that discards every card that was not applied. */
export const DISCARD_ALL_LABEL = 'Descartar todas'

/** What the list says while Word is slow to answer. */
export const WORD_BUSY_NOTE = 'Word sigue trabajando; las siguientes acciones esperan su turno.'

/** The label of the toast button that brings discarded cards back. */
export const UNDO_DISCARD_LABEL = 'Deshacer'
