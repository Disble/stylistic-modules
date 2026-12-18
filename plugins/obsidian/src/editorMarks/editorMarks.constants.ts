import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { Mark } from '../review/review.types'
import { markOf } from './editorMarks.helpers'

/** The class of a pending suggestion's highlight in the editor. */
const MARK_CLASS = 'stylistic-mark'

/** Replaces every highlight of the editor with these. */
export const SET_MARKS = StateEffect.define<Mark[]>()

/** Removes the highlight of one card, by id. */
export const REMOVE_MARK = StateEffect.define<string>()

/** Draws the highlight of card `id` as the one the author picked in the pane; the others are drawn as usual. */
export const SET_ACTIVE_MARK = StateEffect.define<string>()

/** The highlights of the pending suggestions. They are decorations only, so the file is not touched, and they follow the text as the author types. */
export const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(SET_MARKS)) {
        next = Decoration.set(effect.value.map((mark) => markOf(MARK_CLASS, mark.id, mark.severity, false).range(mark.from, mark.to)), true)
      } else if (effect.is(REMOVE_MARK)) {
        next = next.update({ filter: (_from, _to, value) => value.spec.id !== effect.value })
      } else if (effect.is(SET_ACTIVE_MARK)) {
        const ranges: ReturnType<Decoration['range']>[] = []
        next.between(0, transaction.newDoc.length, (from, to, value) => {
          ranges.push(markOf(MARK_CLASS, String(value.spec.id), value.spec.severity as Mark['severity'], value.spec.id === effect.value).range(from, to))
        })
        next = Decoration.set(ranges, true)
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field)
})
