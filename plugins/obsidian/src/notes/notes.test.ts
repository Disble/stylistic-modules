import { describe, expect, it } from 'vitest'
import { pickView } from './notes.helpers'

describe('pickView', () => {
  it('keeps the last view while its tab is open and otherwise takes the first open one', () => {
    expect(pickView('b', ['a', 'b'])).toBe('b')
    expect(pickView('gone', ['a', 'b'])).toBe('a')
    expect(pickView(undefined, ['a'])).toBe('a')
    expect(pickView('gone', [])).toBeUndefined()
  })
})
