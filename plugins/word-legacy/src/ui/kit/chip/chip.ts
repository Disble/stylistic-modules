import { el } from '../dom/dom'
import { createIcon } from '../icon/icon'
import type { ChipOptions, DefaultChipOptions } from './chip.types'

/** A pill-shaped filter chip: a toggle with a count, or a removable active chip. */
export function createChip(options: ChipOptions): HTMLButtonElement {
  const node = el('button', 'chip' + (options.active ? ' chip-active' : '')) as HTMLButtonElement
  node.setAttribute('type', 'button')
  if (options.ariaLabel) node.setAttribute('aria-label', options.ariaLabel)
  if (!options.removable) node.setAttribute('aria-pressed', options.active ? 'true' : 'false')
  node.appendChild(el('span', 'chip-label', options.label))
  if (options.count !== undefined) node.appendChild(el('span', 'chip-count', String(options.count)))
  if (options.removable) {
    const icon = createIcon({ name: 'dismiss', size: 12 })
    icon.setAttribute('class', 'icon chip-x')
    node.appendChild(icon)
  }
  node.addEventListener('click', function (event) {
    event.stopPropagation()
    options.onClick()
  })
  return node
}

/** The default «Todas» chip: active, without × and not removable. */
export function createDefaultChip(options: DefaultChipOptions): HTMLSpanElement {
  const node = el('span', 'chip chip-active chip-default') as HTMLSpanElement
  node.setAttribute('aria-label', options.ariaLabel)
  node.appendChild(el('span', 'chip-label', options.label))
  return node
}
