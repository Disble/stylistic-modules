// One suggestion card, as the main add-in's ResultSuggestionCard draws it.
import { el } from '../kit/dom/dom'
import { visualState, renderBadges, appendContent, appendNotes, footerOf, moreRow, changedBlock, editBlockOf } from './card.helpers'
import type { CardView, CardHandlers } from './card.types'


/** One suggestion's card. */
export function renderCard(view: CardView, handlers: CardHandlers): HTMLElement {
  const item = view.item
  const node = el('li', 'card card-' + visualState(item))
  node.setAttribute('data-suggestion-id', item.suggestion.id)
  node.appendChild(el('span', 'card-stripe'))
  node.appendChild(renderBadges(item))
  appendContent(node, item, handlers)
  appendNotes(node, view)
  const live = el('div', 'sr-only card-live', view.announcement || '')
  live.setAttribute('role', 'status')
  live.setAttribute('aria-live', 'polite')
  live.setAttribute('aria-atomic', 'true')
  node.appendChild(live)
  const changed = changedBlock(view, handlers)
  if (changed) node.appendChild(changed)
  const field = editBlockOf(view, handlers)
  if (field) node.appendChild(field)
  const footer = footerOf(view, handlers)
  if (footer) node.appendChild(footer)
  const more = moreRow(view, handlers)
  if (more) node.appendChild(more)
  return node
}
