// One suggestion card, as the main add-in's ResultSuggestionCard draws it.
import { el } from '../kit/dom/dom'
import { visualState, renderBadges, appendContent, appendNotes, appendLive, footerOf, moreRow, changedBlock, editBlockOf } from './card.helpers'
import type { CardView, CardHandlers } from './card.types'

/** One suggestion's card, in the approved order for its normal and editing states. */
export function renderCard(view: CardView, handlers: CardHandlers): HTMLElement {
  const item = view.item
  const node = el('li', 'card card-' + visualState(item))
  node.setAttribute('data-suggestion-id', item.suggestion.id)
  node.appendChild(el('span', 'card-stripe'))
  node.appendChild(renderBadges(item))
  const reasonIncluded = appendContent(node, item, handlers, view.editing)
  if (item.status === 'failed') {
    appendNotes(node, view)
    appendLive(node, view)
    const footer = footerOf(view, handlers)
    if (footer) node.appendChild(footer)
    return node
  }
  if (view.editing) {
    const field = editBlockOf(view, handlers)
    if (field) node.appendChild(field)
    if (!reasonIncluded) node.appendChild(el('div', 'card-justification', item.suggestion.justification))
    return node
  }
  if (!reasonIncluded) {
    const changed = changedBlock(view, handlers)
    if (changed) node.appendChild(changed)
    node.appendChild(el('div', 'card-justification', item.suggestion.justification))
  }
  appendNotes(node, view)
  appendLive(node, view)
  const footer = footerOf(view, handlers)
  if (footer) node.appendChild(footer)
  const more = moreRow(view, handlers)
  if (more) node.appendChild(more)
  return node
}
