import type { AppContext } from '../app/app.types'
import { el } from '../kit/dom/dom'
import { restoringSkeleton } from '../hero/hero'
import { statusBarNode } from '../appChrome/appChrome'
import { settingsView, phaseView } from './appViews.helpers'

/** The body of the pane: the skeleton while restoring, the settings, a card's questions, or the screen of the flow's phase. */
export function body(ctx: AppContext): HTMLElement {
  const s = ctx.s
  const node = el('div', 'view')
  if (s.restoring) {
    node.appendChild(restoringSkeleton())
    return node
  }
  if (ctx.inquiry.open) {
    node.appendChild(ctx.inquiry.open.panel.node)
    return node
  }
  if (s.view === 'settings') {
    settingsView(ctx, node)
    return node
  }
  phaseView(ctx, node)
  // The main add-in puts its status bar after the screen it belongs to.
  const bar = statusBarNode(s)
  if (bar) node.appendChild(bar)
  return node
}