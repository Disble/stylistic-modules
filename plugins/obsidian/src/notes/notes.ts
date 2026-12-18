import { MarkdownView } from 'obsidian'
import type { App } from 'obsidian'
import type { NoteHandle } from '../session/session.types'
import { handleOf, pickView } from './notes.helpers'

/**
 * The note of the Markdown editor the author used last. The plugin's own pane takes focus when it is clicked, so the
 * active view is not enough: the last Markdown view seen is kept while its tab is open.
 */
export function createNotes(app: App) {
  let last: MarkdownView | undefined
  return {
    seen(): void {
      const active = app.workspace.getActiveViewOfType(MarkdownView)
      if (active) last = active
    },
    current(): NoteHandle | undefined {
      const open = app.workspace.getLeavesOfType('markdown').map((leaf) => leaf.view as MarkdownView)
      const view = pickView(last, open)
      return view?.file ? handleOf(view, view.file.path, view.file.basename) : undefined
    }
  }
}
