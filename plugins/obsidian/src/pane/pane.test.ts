import { describe, expect, it } from 'vitest'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
import type { Card } from '../review/review.types'
import { categoryLabel, groupCards, isFinished, noticeOf } from './pane.helpers'

/** A card in the given status. */
function card(id: string, status: Card['status']): Card {
  return { id, category: 'estilo', type: 'track-change', context: 'c', anchor: 'a', justification: 'j', status }
}

describe('noticeOf', () => {
  it('shows the missing token as soon as the pane opens, and gives way to what the session says', () => {
    expect(noticeOf(undefined, true)).toBe(MISSING_TOKEN_MESSAGE)
    expect(noticeOf('Hecho.', true)).toBe('Hecho.')
    expect(noticeOf(undefined, false)).toBeUndefined()
  })
})

describe('groupCards', () => {
  it('splits the cards into the ones waiting, the ones settled and the ones not applied, in review order', () => {
    const groups = groupCards([card('a', 'pending'), card('b', 'not-applied'), card('c', 'accepted'), card('d', 'rejected'), card('e', 'pending')])
    expect(groups.active.map((found) => found.id)).toEqual(['a', 'e'])
    expect(groups.processed.map((found) => found.id)).toEqual(['c', 'd'])
    expect(groups.failed.map((found) => found.id)).toEqual(['b'])
  })
})

describe('categoryLabel', () => {
  it('gives the key back when the category is not a known one', () => {
    expect(categoryLabel('desconocida')).toBe('desconocida')
  })
})

describe('isFinished', () => {
  it('is true once there are cards and none waits for the author, even if some were not applied', () => {
    expect(isFinished([card('a', 'accepted'), card('b', 'rejected'), card('c', 'not-applied')])).toBe(true)
    expect(isFinished([card('a', 'accepted'), card('b', 'pending')])).toBe(false)
    expect(isFinished([])).toBe(false)
  })
})
