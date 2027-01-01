// The results screen: summary strip, filter area and the three sections of cards (ResultsPanel in the main add-in).
import { CLEAR_FILTER_LABEL, NO_RESULTS_IN_FILTER_MESSAGE, NO_RESULTS_MESSAGE } from '@stylistic/design'
import { filterItems, progressOf, summaryText } from '../../domain/results/results'
import { GROUP_ORDER } from '../../domain/results/results.constants'
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { renderFilters } from './filters'
import type { ResultsModel, ResultsHandlers } from './results.types'
import { appendBanners, appendGroup } from './results.helpers'


/**
 * The filter bar is pinned by structure (Trident has no position: sticky): it is the first child of `.results`,
 * above `.results-scroll`, the only element that scrolls. Its inline panel stays in the same place and the list
 * shrinks to what is left.
 */
export function renderResults(model: ResultsModel, handlers: ResultsHandlers): HTMLElement {
  const frame = el('div', 'results')
  const items = model.state.items
  const summary = summaryText(progressOf(items, model.resolving, model.state.chunkErrors || 0), !!model.state.selection)
  if (items.length > 0) frame.appendChild(renderFilters(model, handlers, summary))
  const root = el('div', 'results-scroll')
  frame.appendChild(root)
  appendBanners(root, model)

  const shown = filterItems(items, model.resolving, model.filter)
  if (shown.length === 0) {
    const empty = el('div', 'empty-wrap')
    empty.appendChild(el('p', 'empty', items.length > 0 ? NO_RESULTS_IN_FILTER_MESSAGE : NO_RESULTS_MESSAGE))
    if (items.length > 0) {
      empty.appendChild(createButton({ label: CLEAR_FILTER_LABEL, size: 'small', onClick: handlers.onClearFilters }))
    }
    root.appendChild(empty)
    return frame
  }
  for (let g = 0; g < GROUP_ORDER.length; g++) appendGroup(root, GROUP_ORDER[g] as (typeof GROUP_ORDER)[number], shown, model, handlers)
  return frame
}
