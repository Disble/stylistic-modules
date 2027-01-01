import { ItemView } from 'obsidian'
import type { WorkspaceLeaf } from 'obsidian'
import { FluentProvider, RendererProvider, createDOMRenderer } from '@fluentui/react-components'
import { App, paneTheme } from '@stylistic/ui'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import type { GriffelRenderer } from '@fluentui/react-components'
import type { PaneActions } from '../paneActions/paneActions.types'
import type { PaneFeed } from '../paneFeed/paneFeed.types'
import { CONTAINER_ID, FRAME_CLASS, FRAME_PAGE, PANE_ICON, PANE_NAME, PANE_VIEW_TYPE } from './pane.constants'
import { applyFrameTheme, isDarkTheme } from './pane.helpers'

/** The side pane: the shared review pane of the Word add-in, fed from the review of the open note and drawn in a frame of its own. */
export class StylisticPane extends ItemView {
  private root: Root | undefined
  private page: Document | undefined
  private renderer: GriffelRenderer | undefined
  private stopFeed: (() => void) | undefined

  constructor(leaf: WorkspaceLeaf, private readonly feed: PaneFeed, private readonly actions: PaneActions) {
    super(leaf)
  }

  getViewType(): string {
    return PANE_VIEW_TYPE
  }

  getDisplayText(): string {
    return PANE_NAME
  }

  getIcon(): string {
    return PANE_ICON
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty()
    const frame = this.contentEl.ownerDocument.createElement('iframe')
    frame.className = FRAME_CLASS
    frame.title = PANE_NAME
    const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }))
    frame.srcdoc = FRAME_PAGE
    this.contentEl.appendChild(frame)
    await loaded
    const page = frame.contentDocument
    const container = page?.getElementById(CONTAINER_ID)
    if (!page || !container) return
    await this.actions.hydrate()
    this.stopFeed = this.feed.start()
    this.page = page
    this.renderer = createDOMRenderer(page)
    this.root = createRoot(container)
    this.render()
    this.registerEvent(this.app.workspace.on('css-change', () => this.render()))
  }

  /** Draws the pane light or dark, as Obsidian's theme is now; Obsidian says `css-change` when the author switches it. */
  private render(): void {
    const { root, page, renderer } = this
    if (!root || !page || !renderer) return
    const dark = isDarkTheme(this.contentEl.ownerDocument.body)
    const { fluent, background } = paneTheme(dark)
    applyFrameTheme(page, dark, background)
    const app = createElement(FluentProvider, { theme: fluent, targetDocument: page }, createElement(App, this.actions.app))
    root.render(createElement(RendererProvider, { renderer, targetDocument: page, children: app }))
  }

  async onClose(): Promise<void> {
    this.stopFeed?.()
    this.root?.unmount()
    this.contentEl.empty()
  }
}
