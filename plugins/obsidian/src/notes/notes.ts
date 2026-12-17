import { MarkdownView } from 'obsidian'
import type { App } from 'obsidian'
import type { EditorView } from '@codemirror/view'
import { dropMark, markRangeOf, putMarks, scrollToMark } from '../editorMarks/editorMarks'
import type { NoteHandle } from '../session/session.types'

/** Obsidian's editor wraps a CodeMirror 6 view; the plugin's highlights live in it. */
function viewOf(view: MarkdownView): EditorView {
  return (view.editor as unknown as { cm: EditorView }).cm
}

function handleOf(view: MarkdownView, path: string): NoteHandle {
  const editor = view.editor
  return {
    path,
    text: () => editor.getValue(),
    replace: (from, to, text) => editor.replaceRange(text, editor.offsetToPos(from), editor.offsetToPos(to)),
    markRange: (id) => markRangeOf(viewOf(view).state, id),
    setMarks: (marks) => putMarks(viewOf(view), marks),
    removeMark: (id) => dropMark(viewOf(view), id),
    reveal: (id) => scrollToMark(viewOf(view), id)
  }
}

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
      const view = last && open.includes(last) ? last : open[0]
      return view?.file ? handleOf(view, view.file.path) : undefined
    }
  }
}
