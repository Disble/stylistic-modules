import { describe, expect, it } from 'vitest'
import { NOT_FOUND_MESSAGE } from '@stylistic/core'
import { locateInNote } from './noteText'

describe('locateInNote', () => {
  it('places a suggestion at its offsets in the note and refuses one that is not in the text with the existing reason', () => {
    const note = 'Primera línea del texto.\n\nLa casa estaba vacía y silenciosa.\n'
    const [found, missing] = locateInNote(note, [
      { context: 'La casa estaba vacía', anchor: 'vacía', type: 'track-change', suggestedText: 'desierta' },
      { context: 'El perro corría', anchor: 'corría', type: 'track-change', suggestedText: 'corrió' }
    ])
    const from = note.indexOf('vacía')
    expect(found).toEqual({ placed: true, from, to: from + 'vacía'.length })
    expect(missing).toMatchObject({ placed: false, reason: 'not-found', message: NOT_FOUND_MESSAGE })
  })
})
