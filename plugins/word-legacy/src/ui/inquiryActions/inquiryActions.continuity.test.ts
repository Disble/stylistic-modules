import { describe, expect, it, vi } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import { createInquiryState } from './inquiryActions'
import { entryOf } from './inquiryActions.helpers'

/** Builds a synthetic card marked in the document. */
function item(id: string, context: string, anchor: string, suggestedText = 'nuevo'): Item {
  return {
    suggestion: { id: id, context: context, anchor: anchor, justification: 'Porque sí', category: 'Style', severity: 'high', type: 'track-change', suggestedText: suggestedText },
    status: 'marked',
    tag: 'stylistic:track-change:' + id
  }
}

describe('inquiry continuity wiring', () => {
  it('forwards stop to the Hub with the question progress id', async function () {
    const asked: InquiryRequest[] = []
    const stopped: string[] = []
    const ctx = {
      root: document.createElement('div'),
      s: { current: { items: [] }, flow: undefined },
      inquiry: { ...createInquiryState(), available: true, progress: true },
      render: function () {},
      env: {
        inquiries: {
          canInquire: function () { return Promise.resolve(true) },
          inquire: function (request: InquiryRequest) {
            asked.push(request)
            return new Promise<InquiryReply>(function () {})
          },
          inquiryProgress: function () { return Promise.resolve({ steps: [] }) },
          inquiryStop: function (progressId: string) {
            stopped.push(progressId)
            return Promise.reject(new Error('ignored'))
          }
        }
      }
    } as unknown as AppContext
    const entry = entryOf(ctx, item('a', 'The a ship.', 'a'), function () {})
    entry.session.edit('Why?')
    entry.session.send()
    const progressId = (asked[0] as { progressId?: string }).progressId
    expect(progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
    entry.session.stop()
    expect(stopped).toEqual([progressId])
    expect(entry.session.pending).toBe(false)
    expect(entry.session.history[0]).toMatchObject({ kind: 'attempt', attempt: { failure: { kind: 'stopped' } } })
  })

  it('records consulted on the flow once when proposalText is announced, and never otherwise', async function () {
    const makeCtx = function (proposalText: boolean) {
      const consulted = vi.fn()
      const ctx = {
        root: document.createElement('div'),
        s: { current: { items: [item('a', 'The a ship.', 'a')] }, flow: { noteConsulted: consulted } },
        inquiry: { ...createInquiryState(), available: true, progress: false, proposalText: proposalText },
        render: function () {},
        env: {
          inquiries: {
            canInquire: function () { return Promise.resolve(true) },
            inquire: function () { return Promise.resolve({ threadId: 't', answer: 'Sí.' }) }
          }
        }
      } as unknown as AppContext
      return { ctx: ctx, consulted: consulted }
    }
    const announced = makeCtx(true)
    const entry = entryOf(announced.ctx, item('a', 'The a ship.', 'a'), function () {})
    entry.session.edit('Why?')
    await entry.session.send()!
    expect(announced.consulted).toHaveBeenCalledTimes(1)
    expect(announced.consulted).toHaveBeenCalledWith('a')
    entry.session.edit('Again?')
    await entry.session.send()!
    expect(announced.consulted).toHaveBeenCalledTimes(1)

    const silent = makeCtx(false)
    const other = entryOf(silent.ctx, item('a', 'The a ship.', 'a'), function () {})
    other.session.edit('Why?')
    await other.session.send()!
    expect(silent.consulted).not.toHaveBeenCalled()
  })
})
