import {
  KNOWN_CATEGORIES,
  clearResultsFilterGroup,
  toggleResultsFilterCategory,
  toggleResultsFilterState
} from '@stylistic/core'
import type {
  ResultsFilterCounts,
  ResultsFilterGroup,
  ResultsFilterSelection,
  ResultsFilterState
} from '@stylistic/core'
import {
  ACTIVE_FILTERS_LABEL,
  CHIP_LABELS,
  CLEAR_FILTERS_LABEL,
  DEFAULT_FILTER_CHIP_LABEL,
  FILTER_GROUP_LABELS,
  FILTER_PANEL_ARIA_LABEL,
  FILTERS_BUTTON_LABEL,
  NEXT_FILTERS_LABEL,
  PREVIOUS_FILTERS_LABEL,
  REMOVE_FILTER_PREFIX
} from '@stylistic/design'
import { el, setClass } from '../kit/dom/dom'
import { createButton } from '../kit/button/button'
import { createChip, createDefaultChip } from '../kit/chip/chip'
import { createIcon } from '../kit/icon/icon'
import {
  FILTER_ALL_VALUE,
  FILTER_CATEGORY_GROUP_ID,
  FILTER_FOCUS_TRIGGER,
  FILTER_PANEL_ID,
  FILTER_STATE_GROUP_ID,
  FILTER_STATE_OPTIONS
} from './filters.constants'
import type { FilterOption, FilterStateOption, SelectedFilterChip } from './filters.types'
import type { ResultsHandlers, ResultsModel } from './results.types'

/** Focus key of an open-panel option. */
function optionFocusKey(group: ResultsFilterGroup, value: string): string {
  return 'option:' + group + ':' + value
}

/** Focus key of a removable active chip. */
function chipFocusKey(chip: SelectedFilterChip): string {
  return 'remove:' + chip.group + ':' + chip.value
}

/** Builds the removable chips of the closed row in category-then-state order. */
export function buildSelectedChips(selection: ResultsFilterSelection): SelectedFilterChip[] {
  const chips: SelectedFilterChip[] = []
  const categories: { [key: string]: boolean } = {}
  for (let index = 0; index < selection.categories.length; index++) {
    categories[selection.categories[index] as string] = true
  }
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    const known = KNOWN_CATEGORIES[index] as { key: string; label: string }
    if (categories[known.key]) {
      chips.push({
        group: 'categories',
        value: known.key,
        label: known.label,
        ariaLabel: REMOVE_FILTER_PREFIX + known.label
      })
    }
  }
  const states: { [key: string]: boolean } = {}
  for (let index = 0; index < selection.states.length; index++) {
    states[selection.states[index] as string] = true
  }
  for (let index = 0; index < FILTER_STATE_OPTIONS.length; index++) {
    const option = FILTER_STATE_OPTIONS[index] as FilterStateOption
    if (states[option.state]) {
      chips.push({
        group: 'states',
        value: option.state,
        label: option.label,
        ariaLabel: REMOVE_FILTER_PREFIX + option.label
      })
    }
  }
  return chips
}

/** Tells which chip receives focus after removing one: next, else previous, else the button. */
function resolveFilterFocusIndex(removedIndex: number, remainingCount: number): number {
  if (remainingCount <= 0) return -1
  return removedIndex < remainingCount ? removedIndex : remainingCount - 1
}

/** The focus key of the chip after a removal, or the Filtros button when nothing remains. */
function focusKeyAfterRemoval(chips: readonly SelectedFilterChip[], removedIndex: number): string {
  const remaining = chips.length - 1
  if (remaining <= 0) return FILTER_FOCUS_TRIGGER
  const targetIndex = resolveFilterFocusIndex(removedIndex, remaining)
  let seen = -1
  for (let index = 0; index < chips.length; index++) {
    if (index === removedIndex) continue
    seen++
    if (seen === targetIndex) return chipFocusKey(chips[index] as SelectedFilterChip)
  }
  return FILTER_FOCUS_TRIGGER
}

/** Applies the rail classes and disabled ends from the viewport's scrollWidth and scrollLeft. */
export function syncFilterRow(row: HTMLElement): void {
  const viewport = row.querySelector('.rail-viewport') as HTMLElement | null
  const wrap = row.querySelector('.rail-wrap') as HTMLElement | null
  if (!viewport || !wrap) return
  const hasScroll = viewport.scrollWidth > row.clientWidth
  const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
  const canLeft = hasScroll && viewport.scrollLeft > 0.5
  const canRight = hasScroll && viewport.scrollLeft < maxScroll - 0.5
  setClass(row, 'has-scroll', hasScroll)
  setClass(wrap, 'can-left', canLeft)
  setClass(wrap, 'can-right', canRight)
  const prev = row.querySelector('.rail-btn.prev') as HTMLButtonElement | null
  const next = row.querySelector('.rail-btn.next') as HTMLButtonElement | null
  if (prev) prev.disabled = !hasScroll || !canLeft
  if (next) next.disabled = !hasScroll || !canRight
}

/** Scrolls the rail about one visible width; scrollLeft stays the only truth. */
function scrollRail(row: HTMLElement, direction: -1 | 1): void {
  const viewport = row.querySelector('.rail-viewport') as HTMLElement | null
  if (!viewport) return
  const step = Math.max(48, Math.round(viewport.clientWidth * 0.8))
  const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
  viewport.scrollLeft = Math.max(0, Math.min(maxScroll, viewport.scrollLeft + direction * step))
  syncFilterRow(row)
}

/** Finds the button the focused chip belongs to without Element.closest (not in IE11). */
function buttonInside(node: EventTarget | null, stop: HTMLElement): HTMLElement | null {
  let current = node as Node | null
  while (current && current !== stop) {
    if (current.nodeType === 1 && (current as HTMLElement).tagName === 'BUTTON') return current as HTMLElement
    current = current.parentNode
  }
  return null
}

/** Scrolls a focused chip fully into view inside the rail viewport. */
function revealFocusedChip(row: HTMLElement, event: Event): void {
  const viewport = row.querySelector('.rail-viewport') as HTMLElement | null
  if (!viewport) return
  const chip = buttonInside(event.target, viewport)
  if (!chip) return
  const chipRect = chip.getBoundingClientRect()
  const viewportRect = viewport.getBoundingClientRect()
  let delta = 0
  if (chipRect.left < viewportRect.left) delta = Math.floor(chipRect.left - viewportRect.left)
  else if (chipRect.right > viewportRect.right) delta = Math.ceil(chipRect.right - viewportRect.right)
  if (delta !== 0) {
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
    viewport.scrollLeft = Math.max(0, Math.min(maxScroll, viewport.scrollLeft + delta))
  }
  syncFilterRow(row)
}

/** One labelled group of the open panel. */
function renderFilterGroup(
  group: ResultsFilterGroup,
  label: string,
  groupId: string,
  options: readonly FilterOption[],
  selection: ResultsModel['filter'],
  handlers: ResultsHandlers
): HTMLElement {
  const node = el('div', 'filter-group')
  const heading = el('h3', 'filter-group-label', label)
  heading.id = groupId
  node.appendChild(heading)
  const cloud = el('div', 'chip-cloud')
  cloud.setAttribute('role', 'group')
  cloud.setAttribute('aria-labelledby', groupId)
  for (let index = 0; index < options.length; index++) {
    const option = options[index] as FilterOption
    const chip = createChip({
      label: option.label,
      count: option.count,
      active: option.active,
      onClick: function () {
        const next = option.value === FILTER_ALL_VALUE
          ? clearResultsFilterGroup(selection, group)
          : group === 'categories'
            ? toggleResultsFilterCategory(selection, option.value)
            : toggleResultsFilterState(selection, option.value as ResultsFilterState)
        handlers.onFilterChange(next)
      }
    })
    chip.setAttribute('data-filter-group', group)
    chip.setAttribute('data-filter-value', option.value)
    chip.setAttribute('data-filter-focus', optionFocusKey(group, option.value))
    cloud.appendChild(chip)
  }
  node.appendChild(cloud)
  return node
}

/** One removable chip of the closed row. */
function activeFilterChipNode(
  chip: SelectedFilterChip,
  chips: readonly SelectedFilterChip[],
  index: number,
  selection: ResultsModel['filter'],
  handlers: ResultsHandlers
): HTMLElement {
  const node = createChip({
    label: chip.label,
    ariaLabel: chip.ariaLabel,
    active: true,
    removable: true,
    onClick: function () {
      const next = chip.group === 'categories'
        ? toggleResultsFilterCategory(selection, chip.value)
        : toggleResultsFilterState(selection, chip.value as ResultsFilterState)
      handlers.onFilterChange(next, focusKeyAfterRemoval(chips, index))
    }
  })
  node.setAttribute('data-filter-group', chip.group)
  node.setAttribute('data-filter-value', chip.value)
  node.setAttribute('data-filter-focus', chipFocusKey(chip))
  return node
}

/** The top row with the Filtros button. */
export function renderFilterTrigger(isOpen: boolean, selectedCount: number, onToggle: () => void): HTMLElement {
  const top = el('div', 'filter-top-row')
  const trigger = el('button', 'filter-trigger' + (isOpen ? ' filter-trigger-expanded' : '')) as HTMLButtonElement
  trigger.setAttribute('type', 'button')
  trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false')
  trigger.setAttribute('aria-controls', FILTER_PANEL_ID)
  trigger.setAttribute('data-filter-focus', FILTER_FOCUS_TRIGGER)
  const triggerIcon = el('span', 'trigger-icon')
  triggerIcon.appendChild(createIcon({ name: isOpen ? 'filterFilled' : 'filter', size: 12 }))
  trigger.appendChild(triggerIcon)
  const triggerText = el('span', 'trigger-text')
  triggerText.appendChild(el('span', 'trigger-label', FILTERS_BUTTON_LABEL))
  if (selectedCount > 0) triggerText.appendChild(el('span', 'filter-badge', ' (' + selectedCount + ')'))
  trigger.appendChild(triggerText)
  trigger.addEventListener('click', function (event) {
    event.stopPropagation()
    onToggle()
  })
  top.appendChild(trigger)
  return top
}

/** The open inline panel with both groups and Limpiar filtros. */
export function renderFilterPanel(
  counts: ResultsFilterCounts,
  selection: ResultsFilterSelection,
  selectedCount: number,
  handlers: ResultsHandlers
): HTMLElement {
  const panel = el('div', 'filter-panel')
  panel.id = FILTER_PANEL_ID
  panel.setAttribute('role', 'region')
  panel.setAttribute('aria-label', FILTER_PANEL_ARIA_LABEL)
  const chosenCategories: { [key: string]: boolean } = {}
  for (let index = 0; index < selection.categories.length; index++) {
    chosenCategories[selection.categories[index] as string] = true
  }
  const chosenStates: { [key: string]: boolean } = {}
  for (let index = 0; index < selection.states.length; index++) {
    chosenStates[selection.states[index] as string] = true
  }
  const categoryOptions: FilterOption[] = [
    { value: FILTER_ALL_VALUE, label: CHIP_LABELS.all, count: counts.categoriesAll, active: selection.categories.length === 0 }
  ]
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    const known = KNOWN_CATEGORIES[index] as { key: string; label: string }
    categoryOptions.push({
      value: known.key,
      label: known.label,
      count: counts.categories[known.key] || 0,
      active: !!chosenCategories[known.key]
    })
  }
  const stateOptions: FilterOption[] = [
    { value: FILTER_ALL_VALUE, label: CHIP_LABELS.all, count: counts.statesAll, active: selection.states.length === 0 }
  ]
  for (let index = 0; index < FILTER_STATE_OPTIONS.length; index++) {
    const option = FILTER_STATE_OPTIONS[index] as FilterStateOption
    stateOptions.push({
      value: option.state,
      label: option.label,
      count: counts.states[option.state] || 0,
      active: !!chosenStates[option.state]
    })
  }
  panel.appendChild(renderFilterGroup('categories', FILTER_GROUP_LABELS.categories, FILTER_CATEGORY_GROUP_ID, categoryOptions, selection, handlers))
  panel.appendChild(renderFilterGroup('states', FILTER_GROUP_LABELS.states, FILTER_STATE_GROUP_ID, stateOptions, selection, handlers))
  const foot = el('div', 'filter-panel-foot')
  const clear = createButton({
    label: CLEAR_FILTERS_LABEL,
    variant: 'subtle',
    size: 'small',
    disabled: selectedCount === 0,
    onClick: function () { handlers.onClearFilters() }
  })
  clear.setAttribute('data-filter-focus', 'clear')
  foot.appendChild(clear)
  panel.appendChild(foot)
  return panel
}

/** The closed active-filter row with its rail viewport, arrows and fades. */
export function renderFilterRail(
  selectedChips: readonly SelectedFilterChip[],
  selection: ResultsFilterSelection,
  handlers: ResultsHandlers
): HTMLElement {
  const row = el('div', 'filter-selected-row')
  row.setAttribute('aria-label', ACTIVE_FILTERS_LABEL)
  const prev = createButton({
    ariaLabel: PREVIOUS_FILTERS_LABEL,
    variant: 'subtle',
    size: 'small',
    iconOnly: true,
    icon: createIcon({ name: 'chevronLeft', size: 20 }),
    onClick: function () { scrollRail(row, -1) }
  })
  prev.className = prev.className + ' rail-btn prev'
  prev.setAttribute('data-filter-focus', 'rail:prev')
  const next = createButton({
    ariaLabel: NEXT_FILTERS_LABEL,
    variant: 'subtle',
    size: 'small',
    iconOnly: true,
    icon: createIcon({ name: 'chevronRight', size: 20 }),
    onClick: function () { scrollRail(row, 1) }
  })
  next.className = next.className + ' rail-btn next'
  next.setAttribute('data-filter-focus', 'rail:next')
  const wrap = el('div', 'rail-wrap')
  const viewport = el('div', 'rail-viewport')
  viewport.setAttribute('role', 'group')
  viewport.setAttribute('aria-label', ACTIVE_FILTERS_LABEL)
  const track = el('div', 'rail-track')
  if (selectedChips.length === 0) {
    track.appendChild(createDefaultChip({ label: CHIP_LABELS.all, ariaLabel: DEFAULT_FILTER_CHIP_LABEL }))
  } else {
    for (let index = 0; index < selectedChips.length; index++) {
      const chip = selectedChips[index] as SelectedFilterChip
      track.appendChild(activeFilterChipNode(chip, selectedChips, index, selection, handlers))
    }
  }
  viewport.appendChild(track)
  viewport.addEventListener('scroll', function () { syncFilterRow(row) }, false)
  viewport.addEventListener('focusin', function (event) { revealFocusedChip(row, event) }, false)
  wrap.appendChild(viewport)
  const fadeLeft = el('span', 'rail-fade left')
  fadeLeft.setAttribute('aria-hidden', 'true')
  const fadeRight = el('span', 'rail-fade right')
  fadeRight.setAttribute('aria-hidden', 'true')
  wrap.appendChild(fadeLeft)
  wrap.appendChild(fadeRight)
  row.appendChild(prev)
  row.appendChild(wrap)
  row.appendChild(next)
  return row
}
