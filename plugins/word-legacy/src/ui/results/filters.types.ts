import type { ResultsFilterGroup, ResultsFilterState } from '@stylistic/core'

/** One removable chip of the closed active-filter row. */
export type SelectedFilterChip = Readonly<{
  group: ResultsFilterGroup
  value: string
  label: string
  ariaLabel: string
}>

/** One state option of the open panel. */
export type FilterStateOption = Readonly<{
  state: ResultsFilterState
  label: string
}>

/** One option of the open panel. */
export interface FilterOption {
  value: string
  label: string
  count: number
  active: boolean
}
