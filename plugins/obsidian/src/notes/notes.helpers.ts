import type { MarkdownView } from 'obsidian'
import type { EditorView } from '@codemirror/view'
import { dropMark, markRangeOf, putMarks, scrollToMark } from '../editorMarks/editorMarks'
import type { NoteHandle } from '../session/session.types'

/** Obsidian's editor wraps a CodeMirror 6 view; the plugin's highlights live in it. */
function viewOf(view: MarkdownView): EditorView {
  return (view.editor as unknown as { cm: EditorView }).cm
}

/** The session's handle on the note shown in `view`. */
export function handleOf(view: MarkdownView, path: string, title: string): NoteHandle {
  const editor = view.editor
  return {
    path,
    title,
    text: () => editor.getValue(),
    selection: () => {
      const text = editor.getSelection()
      return text ? { from: editor.posToOffset(editor.getCursor('from')), text } : undefined
    },
    replace: (from, to, text) => editor.replaceRange(text, editor.offsetToPos(from), editor.offsetToPos(to)),
    markRange: (id) => markRangeOf(viewOf(view).state, id),
    setMarks: (marks) => putMarks(viewOf(view), marks),
    removeMark: (id) => dropMark(viewOf(view), id),
    reveal: (id) => scrollToMark(viewOf(view), id)
  }
}

/** The view the note is read from: the last one the author used while its tab is still open, else the first open one. */
export function pickView<T>(last: T | undefined, open: T[]): T | undefined {
  return last && open.includes(last) ? last : open[0]
}
