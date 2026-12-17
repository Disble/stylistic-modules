import { describe, expect, it } from 'vitest'
import { buildApplyFailureBody } from './diagnostics'

/** The host an apply-failure report names. */
const CONTEXT = { addinVersion: '0.1.0', platform: 'PC', version: '16.0.9126' }

describe('buildApplyFailureBody', () => {
  it('builds the hub body with the stage and the host', () => {
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'not-found', stage: 'anchor', message: 'Anchor no encontrado en el contexto' }, 'doc', CONTEXT)).toEqual({
      suggestionId: 's1',
      documentId: 'doc',
      reason: 'not-found',
      stage: 'anchor',
      message: 'Anchor no encontrado en el contexto',
      addinVersion: '0.1.0',
      host: { platform: 'PC', version: '16.0.9126' }
    })
  })

  it('reports a text that is repeated or whose paragraph changed as not found', () => {
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'ambiguous', message: 'm' }, 'doc', CONTEXT)?.reason).toBe('not-found')
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'paragraph-changed', message: 'm' }, 'doc', CONTEXT)?.reason).toBe('not-found')
  })

  it('sends the earlier applied ids', () => {
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'not-found', message: 'm', appliedBefore: ['a', 'b'] }, 'doc', CONTEXT)?.appliedBefore).toEqual(['a', 'b'])
  })

  it('returns nothing for an unreported reason or no document id', () => {
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'conflict', message: 'm' }, 'doc', CONTEXT)).toBeUndefined()
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'unsupported-paragraph-edit', message: 'm' }, 'doc', CONTEXT)).toBeUndefined()
    expect(buildApplyFailureBody({ suggestionId: 's1', reason: 'not-found', message: 'm' }, '', CONTEXT)).toBeUndefined()
  })
})
