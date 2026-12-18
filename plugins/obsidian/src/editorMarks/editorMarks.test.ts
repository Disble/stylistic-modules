import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { SET_ACTIVE_MARK, SET_MARKS, marksField } from './editorMarks.constants'

describe('marksField', () => {
  it('draws each highlight with the class of its severity', () => {
    const state = EditorState.create({ doc: 'Una frase inventada para la prueba.', extensions: [marksField] })
    const next = state.update({
      effects: SET_MARKS.of([
        { id: 'a', from: 0, to: 3, severity: 'high' },
        { id: 'b', from: 4, to: 9, severity: 'low' }
      ])
    }).state
    const classes: string[] = []
    next.field(marksField).between(0, next.doc.length, (_from, _to, value) => {
      classes.push(String(value.spec.class))
    })
    expect(classes).toEqual(['stylistic-mark stylistic-mark-high', 'stylistic-mark stylistic-mark-low'])
  })

  it('draws the highlight of the card the author picked as the active one, and only that one', () => {
    const state = EditorState.create({ doc: 'Una frase inventada para la prueba.', extensions: [marksField] })
    const marked = state.update({
      effects: SET_MARKS.of([
        { id: 'a', from: 0, to: 3, severity: 'high' },
        { id: 'b', from: 4, to: 9, severity: 'low' }
      ])
    }).state
    const classesOf = (current: EditorState): string[] => {
      const classes: string[] = []
      current.field(marksField).between(0, current.doc.length, (_from, _to, value) => {
        classes.push(String(value.spec.class))
      })
      return classes
    }
    const first = marked.update({ effects: SET_ACTIVE_MARK.of('a') }).state
    expect(classesOf(first)).toEqual(['stylistic-mark stylistic-mark-high stylistic-mark-active', 'stylistic-mark stylistic-mark-low'])
    const second = first.update({ effects: SET_ACTIVE_MARK.of('b') }).state
    expect(classesOf(second)).toEqual(['stylistic-mark stylistic-mark-high', 'stylistic-mark stylistic-mark-low stylistic-mark-active'])
  })
})
