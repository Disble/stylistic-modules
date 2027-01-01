import { RESULTS_FILTER_STATES } from '@stylistic/core'
import type { ResultsFilterState } from '@stylistic/core'
import { FILTER_STATE_LABELS } from '@stylistic/design'
import type { FilterStateOption } from './filters.types'

/** Id of the open panel that the Filtros button controls. */
export const FILTER_PANEL_ID = 'results-filter-panel'

/** Id of the Categoría group label. */
export const FILTER_CATEGORY_GROUP_ID = 'results-filter-categories-label'

/** Id of the Estado group label. */
export const FILTER_STATE_GROUP_ID = 'results-filter-states-label'

/** Accessible name of the filter area when there is no summary sentence. */
export const FILTER_AREA_LABEL = 'Filtrar sugerencias'

/** Focus key of the Filtros button. */
export const FILTER_FOCUS_TRIGGER = 'trigger'

/** Option value of the «Todas» chip that clears one group. */
export const FILTER_ALL_VALUE = 'all'

/** The state options in their display order, with their copy. */
export const FILTER_STATE_OPTIONS: ReadonlyArray<FilterStateOption> = [
  { state: RESULTS_FILTER_STATES[0] as ResultsFilterState, label: FILTER_STATE_LABELS.accepted },
  { state: RESULTS_FILTER_STATES[1] as ResultsFilterState, label: FILTER_STATE_LABELS.rejected },
  { state: RESULTS_FILTER_STATES[2] as ResultsFilterState, label: FILTER_STATE_LABELS.failed }
]
