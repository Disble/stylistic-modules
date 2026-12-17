import { describe, expect, it } from 'vitest'
import { selectionMoved } from './editorSelection.helpers'

describe('selectionMoved', () => {
  it('tells the pane when something is or was selected and the selection or the text moved, and stays quiet for a caret that moves with nothing selected', () => {
    expect(selectionMoved(true, false, true)).toBe(true)
    expect(selectionMoved(true, true, false)).toBe(true)
    expect(selectionMoved(true, true, true)).toBe(true)
    expect(selectionMoved(true, false, false)).toBe(false)
    expect(selectionMoved(false, true, true)).toBe(false)
  })
})
