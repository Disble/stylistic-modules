import { describe, expect, it } from 'vitest'
import { decideRecovery } from './suggestionUpdate'

/** The checkpoint of an update from the initial proposal to an alternative. */
const checkpoint = { from: 'celeste', to: 'turquesa' }

describe('decideRecovery', () => {
  it('finishes when the mark already proposes the new text', () => {
    expect(decideRecovery(checkpoint, { proposal: 'turquesa', original: 'intact' })).toBe('finish')
    expect(decideRecovery(checkpoint, { proposal: 'turquesa', original: 'changed' })).toBe('finish')
    expect(decideRecovery(checkpoint, { proposal: 'turquesa', original: 'unknown' })).toBe('finish')
  })

  it('undoes when the mark still proposes the text it had before', () => {
    expect(decideRecovery(checkpoint, { proposal: 'celeste', original: 'intact' })).toBe('undo')
    expect(decideRecovery(checkpoint, { proposal: 'celeste', original: 'changed' })).toBe('undo')
    expect(decideRecovery(checkpoint, { proposal: 'celeste', original: 'unknown' })).toBe('undo')
  })

  it('puts the previous proposal back when the mark is missing and the original is intact', () => {
    expect(decideRecovery(checkpoint, { original: 'intact' })).toBe('put-back')
  })

  it('reports a conflict when the mark is missing and the original changed or its place is unknown', () => {
    expect(decideRecovery(checkpoint, { original: 'changed' })).toBe('conflict')
    expect(decideRecovery(checkpoint, { original: 'unknown' })).toBe('conflict')
  })

  it('reports a conflict when the mark proposes something else', () => {
    expect(decideRecovery(checkpoint, { proposal: 'otra', original: 'intact' })).toBe('conflict')
  })
})
