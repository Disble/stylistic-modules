import { describe, expect, it } from 'vitest'
import type { Hub } from '@stylistic/hub-client'
import { createFeedback } from './feedback'

/** A hub that records the feedback it takes, or refuses it. */
function hubWith(sent: unknown[][], refuse = false): Hub {
  return { feedback: async (...args: unknown[]) => (sent.push(args), refuse ? Promise.reject(new Error('caído')) : undefined) } as unknown as Hub
}

describe('createFeedback', () => {
  it('sends the suggestion, the action and the comment to the hub', () => {
    const sent: unknown[][] = []
    createFeedback(() => hubWith(sent), () => undefined)('a', 'accept', 'Bien.')
    expect(sent).toEqual([['a', 'accept', 'Bien.']])
  })

  it('does nothing without a hub', () => {
    expect(() => createFeedback(() => undefined, () => undefined)('a', 'reject', undefined)).not.toThrow()
  })

  it('never lets a refusal out: it is only reported to the log', async () => {
    const logged: string[] = []
    createFeedback(() => hubWith([], true), (message) => logged.push(message))('a', 'reject', undefined)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(logged).toEqual(['[Stylistic] Feedback not sent: caído'])
  })
})

describe('createFeedback proposal', () => {
  it('sends the proposal as the fourth argument when present', () => {
    const sent: unknown[][] = []
    createFeedback(() => hubWith(sent), () => undefined)('a', 'accept', 'Bien.', { text: 'turquesa', origin: 'alternative' }, true)
    expect(sent).toEqual([['a', 'accept', 'Bien.', { text: 'turquesa', origin: 'alternative' }, true]])
  })
})
