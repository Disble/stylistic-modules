import type { AppContext, DrawnNodes, RenderMemory } from '../app/app.types'
import { isWaiting } from '../flowState/flowState.helpers'
import { waitingProps } from '../appViews/appViews.helpers'
import { statusBarNode, toastNode } from '../appChrome/appChrome'
import { syncFilterRail } from '../results/filters'

/** The filter focus key inside the pane, if the focused element has one. */
function filterFocusOf(root: HTMLElement): string | undefined {
  let node: Node | null = document.activeElement
  while (node && node !== root) {
    if (node.nodeType === 1) {
      const key = (node as HTMLElement).getAttribute('data-filter-focus')
      if (key) return key
    }
    node = node.parentNode
  }
  return undefined
}

/** Puts the focus back on the filter control with the key, when it exists and is not disabled. */
function focusFilterByKey(root: HTMLElement, key: string | undefined): void {
  if (!key) return
  const nodes = root.querySelectorAll('[data-filter-focus]')
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index] as HTMLElement
    if (node.getAttribute('data-filter-focus') !== key) continue
    if (node.tagName === 'BUTTON' && (node as HTMLButtonElement).disabled) return
    node.focus()
    return
  }
}

/** Reads the scroll positions and filter focus before the pane is redrawn. */
export function captureRenderMemory(root: HTMLElement): RenderMemory {
  const body = root.querySelector('.app-body') as HTMLElement | null
  const list = root.querySelector('.results-scroll') as HTMLElement | null
  const rail = root.querySelector('.rail-viewport') as HTMLElement | null
  return {
    body: body ? body.scrollTop : 0,
    list: list ? list.scrollTop : 0,
    rail: rail ? rail.scrollLeft : 0,
    focus: filterFocusOf(root)
  }
}

/** Puts back the scroll positions and filter focus once the new draw is in the document. */
export function restoreRenderMemory(ctx: AppContext, root: HTMLElement, viewNode: HTMLElement, memory: RenderMemory): void {
  const list = viewNode.querySelector('.results-scroll') as HTMLElement | null
  if (list) list.scrollTop = memory.list
  const rail = viewNode.querySelector('.rail-viewport') as HTMLElement | null
  if (rail) rail.scrollLeft = memory.rail
  const pending = ctx.s.filterFocus
  ctx.s.filterFocus = undefined
  focusFilterByKey(root, pending || memory.focus)
  syncFilterRail(root)
}

/** Whether the waiting screen can be patched in place instead of redrawing the frame. */
function canPatch(ctx: AppContext): boolean {
  const s = ctx.s
  return !!s.drawn && !!s.waitingScreen && isWaiting(s.current) && s.view === 'main' && !s.restoring && !s.dialog && ctx.root.contains(s.waitingScreen.node)
}

/** Replaces a node of the last draw with a fresh one made by `make`, in the parent `into`. */
function swapNode(old: HTMLElement | undefined, make: () => HTMLElement | undefined, into: HTMLElement): HTMLElement | undefined {
  if (old && old.parentNode) old.parentNode.removeChild(old)
  const node = make()
  if (node) into.appendChild(node)
  return node
}

/**
 * While the waiting screen stays on screen it is patched in place and the frame is left alone: a css animation
 * restarts when its element is put back in the document, so redrawing the screen would freeze the motion. Only the
 * status bar and the toast, which can change meanwhile, are swapped.
 */
export function patchWaiting(ctx: AppContext): boolean {
  const s = ctx.s
  if (!canPatch(ctx)) return false
  const d = s.drawn as DrawnNodes
  ;(s.waitingScreen as NonNullable<typeof s.waitingScreen>).update(waitingProps(ctx))
  if (d.status !== s.status) {
    d.statusNode = swapNode(d.statusNode, function () { return statusBarNode(s) }, d.view)
    d.status = s.status
  }
  if (d.toast !== s.toast) {
    d.toastNode = swapNode(d.toastNode, function () { return toastNode(s) }, d.app)
    d.toast = s.toast
  }
  return true
}

/** Whether the open questions are on screen already: a redraw behind them would take the focus and the caret away. */
export function showsInquiry(ctx: AppContext): boolean {
  const open = ctx.inquiry.open
  return !!open && ctx.root.contains(open.panel.node)
}

/** A card's questions: the conversation gets the height the rest leaves; on a very short pane the body scrolls. */
export function fitInquiry(content: HTMLElement, height: number): void {
  const body = content.querySelector('.consult-body') as HTMLElement | null
  if (!body) return
  const parts = (body.parentNode as HTMLElement).children
  let taken = 0
  for (let i = 0; i < parts.length; i++) if (parts[i] !== body) taken += Math.ceil((parts[i] as HTMLElement).getBoundingClientRect().height)
  body.style.height = Math.max(0, height - taken) + 'px'
}

/** The settings body, under its fixed header, gets the height that is left. */
export function fitSettings(content: HTMLElement, height: number): void {
  const sb = content.querySelector('.settings-body') as HTMLElement | null
  const head = content.querySelector('.settings-head') as HTMLElement | null
  if (sb && head) sb.style.height = Math.max(0, height - 20 - head.offsetHeight) + 'px'
}

/**
 * Results: what sits above the list (button, selection chip, chips) and below it (status bar) stays out of the
 * scroll, so the list gets whatever height is left.
 */
export function fitResults(content: HTMLElement, height: number): void {
  const list = content.querySelector('.results-scroll') as HTMLElement | null
  if (!list) return
  const bodyTop = content.getBoundingClientRect().top
  const listTop = list.getBoundingClientRect().top
  let below = 0
  for (let n = list.parentNode && (list.parentNode as HTMLElement).nextSibling; n; n = n.nextSibling) {
    if (n.nodeType === 1) below += Math.ceil((n as HTMLElement).getBoundingClientRect().height) + 8
  }
  list.style.height = Math.max(0, Math.floor(height - (listTop - bodyTop) - below)) + 'px'
}