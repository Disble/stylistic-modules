import { describe, expect, it } from 'vitest'
import type { Hub } from '@stylistic/hub-client'
import type { ApplyFailureBody } from '@stylistic/core'
import type { Card } from '../review/review.types'
import { createFailureReporter } from './diagnostics'

/** The host the reports name. */
const HOST = { addinVersion: '0.1.0', platform: 'Obsidian', version: '1.14.4' }

/** A card that was not applied for `reason`, or a pending one. */
function card(id: string, reason?: string, stage?: 'context' | 'anchor'): Card {
  const base = { id, category: 'estilo', type: 'track-change', context: 'c', anchor: 'a', justification: 'j' } as const
  return reason ? { ...base, status: 'not-applied', failure: { reason, message: 'No encontrado', ...(stage ? { stage } : {}) } } : { ...base, status: 'pending' }
}

/** A hub that records the reports it takes. */
function hubWith(sent: ApplyFailureBody[]): Hub {
  return { reportApplyFailure: async (body: ApplyFailureBody) => void sent.push(body) } as unknown as Hub
}

/** Lets the reporter's promises settle. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

describe('createFailureReporter', () => {
  it('reports each card that could not be placed with its reason, stage and the host', async () => {
    const sent: ApplyFailureBody[] = []
    createFailureReporter({ hub: () => hubWith(sent), enabled: async () => true, host: HOST })('doc-1', [card('a'), card('b', 'not-found', 'anchor'), card('c', 'text-changed')])
    await settle()
    expect(sent).toEqual([
      { suggestionId: 'b', documentId: 'doc-1', reason: 'not-found', stage: 'anchor', message: 'No encontrado', addinVersion: '0.1.0', host: { platform: 'Obsidian', version: '1.14.4' } }
    ])
  })

  it('reports a reason the hub does not take as nothing, an ambiguous suggestion as not found and a missing stage as unknown', async () => {
    const sent: ApplyFailureBody[] = []
    createFailureReporter({ hub: () => hubWith(sent), enabled: async () => true, host: HOST })('doc-1', [card('a', 'conflict'), card('b', 'ambiguous')])
    await settle()
    expect(sent.map((body) => [body.suggestionId, body.reason, body.stage])).toEqual([['b', 'not-found', 'unknown']])
  })

  it('sends nothing while the author has it turned off, when the choice cannot be read or without a hub', async () => {
    const sent: ApplyFailureBody[] = []
    const failed = [card('b', 'not-found')]
    createFailureReporter({ hub: () => hubWith(sent), enabled: async () => false, host: HOST })('doc-1', failed)
    createFailureReporter({ hub: () => hubWith(sent), enabled: async () => Promise.reject(new Error('x')), host: HOST })('doc-1', failed)
    createFailureReporter({ hub: () => undefined, enabled: async () => true, host: HOST })('doc-1', failed)
    await settle()
    expect(sent).toEqual([])
  })
})
