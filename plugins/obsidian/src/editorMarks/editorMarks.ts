import type { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { Mark } from '../review/review.types'
import { REMOVE_MARK, SET_ACTIVE_MARK, SET_MARKS, marksField } from './editorMarks.constants'

/** Shows these highlights in the editor, in place of the ones it had. */
export function putMarks(view: EditorView, marks: Mark[]): void {
  view.dispatch({ effects: SET_MARKS.of(marks) })
}

/** Removes the highlight of card `id`. */
export function dropMark(view: EditorView, id: string): void {
  view.dispatch({ effects: REMOVE_MARK.of(id) })
}

/** Where the mark of `id` sits now. */
export function markRangeOf(state: EditorState, id: string): { from: number; to: number } | undefined {
  let found: { from: number; to: number } | undefined
  state.field(marksField).between(0, state.doc.length, (from, to, value) => {
    if (value.spec.id === id) found = { from, to }
  })
  return found
}

/** Scrolls the editor to the highlight of card `id` and draws it as the active one, as Word selects a card's text. */
export function scrollToMark(view: EditorView, id: string): void {
  const range = markRangeOf(view.state, id)
  if (range) view.dispatch({ effects: [EditorView.scrollIntoView(range.from, { y: 'center' }), SET_ACTIVE_MARK.of(id)] })
}
