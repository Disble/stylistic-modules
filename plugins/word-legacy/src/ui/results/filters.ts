import { countSelectedResultsFilters } from '@stylistic/core'
import { countFilters } from '../../domain/results/results'
import { el } from '../kit/dom/dom'
import { FILTER_AREA_LABEL } from './filters.constants'
import {
  buildSelectedChips,
  renderFilterPanel,
  renderFilterRail,
  renderFilterTrigger,
  syncFilterRow
} from './filters.helpers'
import type { ResultsHandlers, ResultsModel } from './results.types'

/** Re-measures every active-filter row of the pane: after drawing it and on window resize. */
export function syncFilterRail(root: HTMLElement): void {
  const rows = root.querySelectorAll('.filter-selected-row')
  for (let index = 0; index < rows.length; index++) syncFilterRow(rows[index] as HTMLElement)
}

/** The two-row filter area: top trigger, open inline panel or closed active-filter rail. */
export function renderFilters(model: ResultsModel, handlers: ResultsHandlers, summary: string): HTMLElement {
  const selection = model.filter
  const counts = countFilters(model.state.items, model.resolving, selection)
  const selectedChips = buildSelectedChips(selection)
  const selectedCount = countSelectedResultsFilters(selection)
  const area = el('section', 'filters')
  area.setAttribute('aria-label', summary || FILTER_AREA_LABEL)
  area.appendChild(renderFilterTrigger(model.filterOpen, selectedCount, handlers.onToggleFilters))
  if (model.filterOpen) {
    area.appendChild(renderFilterPanel(counts, selection, selectedCount, handlers))
  } else {
    area.appendChild(renderFilterRail(selectedChips, selection, handlers))
  }
  return area
}
