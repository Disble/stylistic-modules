import { describe, expect, it } from 'vitest'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { createSession } from './session'
import type { SessionPorts } from './session.types'
import type { Review } from '../review/review.types'

/** A suggestion that cannot be located in the note. */
const MISSING: HubSuggestion = {
  id: 'c', context: 'El tren salió puntual', anchor: 'puntual', suggestedText: 'a tiempo',
  justification: 'Mejora el estilo.', category: 'estilo', severity: 'low', type: 'track-change'
}

/** Session ports with an in-memory store, a note that does not hold the suggestion, and a token that can be present or not. */
function portsWith(saved: { review?: Review }, token: { present: boolean }): SessionPorts {
  return {
    note: () => ({ path: 'a.md', text: () => 'Otro texto.', replace() {}, markRange: () => undefined, setMarks() {}, removeMark() {}, reveal() {} }),
    store: { loadReview: async () => saved.review, saveReview: async (_path, review) => void (saved.review = review) },
    analyse: async () => ({ ok: true, suggestions: [MISSING] }),
    profile: () => 'general',
    newId: () => 'doc-1',
    hasToken: () => token.present
  } as SessionPorts
}

describe('session token notice', () => {
  it('reports a missing token as soon as the session exists and tells the listeners when a token arrives', () => {
    const token = { present: false }
    const session = createSession(portsWith({}, token))
    let heard = 0
    session.subscribe(() => heard++)
    expect(session.state().tokenMissing).toBe(true)
    token.present = true
    session.tokenChanged()
    expect(session.state().tokenMissing).toBe(false)
    expect(heard).toBe(1)
  })
})

describe('session discard', () => {
  it('removes a not-applied card from the review and from the saved review file', async () => {
    const saved: { review?: Review } = {}
    const session = createSession(portsWith(saved, { present: true }))
    await session.analyse()
    expect(session.state().review?.cards.map((card) => card.status)).toEqual(['not-applied'])
    await session.discard('c')
    expect(session.state().review?.cards).toEqual([])
    expect(saved.review?.cards).toEqual([])
  })
})
