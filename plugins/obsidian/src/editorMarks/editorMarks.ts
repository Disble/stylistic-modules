import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { Mark } from '../review/review.types'
import { MARK_CLASS } from './editorMarks.constants'

const setMarks = StateEffect.define<Mark[]>()
const removeMark = StateEffect.define<string>()

function decorate(mark: Mark) {
  return Decoration.mark({ class: MARK_CLASS, id: mark.id }).range(mark.from, mark.to)
}

/** The highlights of the pending suggestions. They are decorations only, so the file is not touched, and they follow the text as the author types. */
export const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setMarks)) next = Decoration.set(effect.value.map(decorate), true)
      else if (effect.is(removeMark)) next = next.update({ filter: (_from, _to, value) => value.spec.id !== effect.value })
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field)
})

export function putMarks(view: EditorView, marks: Mark[]): void {
  view.dispatch({ effects: setMarks.of(marks) })
}

export function dropMark(view: EditorView, id: string): void {
  view.dispatch({ effects: removeMark.of(id) })
}

/** Where the mark of `id` sits now. */
export function markRangeOf(state: EditorState, id: string): { from: number; to: number } | undefined {
  let found: { from: number; to: number } | undefined
  state.field(marksField).between(0, state.doc.length, (from, to, value) => {
    if (value.spec.id === id) found = { from, to }
  })
  return found
}

export function scrollToMark(view: EditorView, id: string): void {
  const range = markRangeOf(view.state, id)
  if (range) view.dispatch({ effects: EditorView.scrollIntoView(range.from, { y: 'center' }) })
}
