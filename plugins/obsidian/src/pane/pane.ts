import { ItemView } from 'obsidian'
import type { WorkspaceLeaf } from 'obsidian'
import { FluentProvider, RendererProvider, createDOMRenderer, webLightTheme } from '@fluentui/react-components'
import { App } from '@stylistic/ui'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import type { PaneActions } from '../paneActions/paneActions.types'
import type { PaneFeed } from '../paneFeed/paneFeed.types'
import { CONTAINER_ID, FRAME_CLASS, FRAME_PAGE, PANE_ICON, PANE_NAME, PANE_VIEW_TYPE } from './pane.constants'

/** The side pane: the shared review pane of the Word add-in, fed from the review of the open note and drawn in a frame of its own. */
export class StylisticPane extends ItemView {
  private root: Root | undefined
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
    this.root = createRoot(container)
    const app = createElement(FluentProvider, { theme: webLightTheme, targetDocument: page }, createElement(App, this.actions.app))
    this.root.render(createElement(RendererProvider, { renderer: createDOMRenderer(page), targetDocument: page, children: app }))
  }

  async onClose(): Promise<void> {
    this.stopFeed?.()
    this.root?.unmount()
    this.contentEl.empty()
  }
}
