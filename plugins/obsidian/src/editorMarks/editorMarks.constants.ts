import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { Mark } from '../review/review.types'

/** The class of a pending suggestion's highlight in the editor. */
const MARK_CLASS = 'stylistic-mark'

/** Replaces every highlight of the editor with these. */
export const SET_MARKS = StateEffect.define<Mark[]>()

/** Removes the highlight of one card, by id. */
export const REMOVE_MARK = StateEffect.define<string>()

/** The highlights of the pending suggestions. They are decorations only, so the file is not touched, and they follow the text as the author types. */
export const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(SET_MARKS)) {
        next = Decoration.set(effect.value.map((mark) => Decoration.mark({ class: `${MARK_CLASS} ${MARK_CLASS}-${mark.severity}`, id: mark.id }).range(mark.from, mark.to)), true)
      } else if (effect.is(REMOVE_MARK)) {
        next = next.update({ filter: (_from, _to, value) => value.spec.id !== effect.value })
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field)
})
