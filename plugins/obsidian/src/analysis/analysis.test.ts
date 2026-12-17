import { describe, expect, it } from 'vitest'
import type { Hub, HubAnalysis } from '@stylistic/hub-client'
import { EMPTY_DOCUMENT_MESSAGE, HUB_NOT_READY_MESSAGE, NO_SUGGESTIONS_MESSAGE } from '@stylistic/design'
import { analyseNote } from './analysis'
import type { AnalysisDeps } from './analysis.types'

/** An analysis as the hub returns it, with the given chunks. */
function analysis(status: string, chunks: Array<{ id: string; status: string; suggestions?: unknown[]; error?: string }>): HubAnalysis {
  return { id: 'an-1', status, chunks: chunks.map((chunk) => ({ suggestions: [], ...chunk })) } as unknown as HubAnalysis
}

/** Dependencies whose hub answers as told; `wait` does not wait. */
function depsWith(hub: Partial<Hub>): AnalysisDeps {
  return { hub: { status: async () => ({ ready: true }), ...hub } as Hub, wait: async () => undefined }
}

/** A note to analyse. */
const INPUT = { documentId: 'doc-1', genre: 'general', text: 'El viaje fue largo.\n' } as const

describe('analyseNote', () => {
  it('says the note is empty without asking the hub', async () => {
    const result = await analyseNote(depsWith({}), { ...INPUT, text: '  \n' })
    expect(result).toEqual({ ok: false, message: EMPTY_DOCUMENT_MESSAGE })
  })

  it('gives the hub reason when it is not ready, or the generic one when it gives none', async () => {
    expect(await analyseNote(depsWith({ status: async () => ({ ready: false, reason: 'Sin modelo.' }) }), INPUT)).toEqual({ ok: false, message: 'Sin modelo.' })
    expect(await analyseNote(depsWith({ status: async () => ({ ready: false }) }), INPUT)).toEqual({ ok: false, message: HUB_NOT_READY_MESSAGE })
  })

  it('reports a start that fails and a poll that fails', async () => {
    const boom = async (): Promise<HubAnalysis> => Promise.reject(new Error('caído'))
    const started = await analyseNote(depsWith({ start: boom }), INPUT)
    const polled = await analyseNote(depsWith({ start: async () => analysis('running', []), poll: boom }), INPUT)
    expect(started).toMatchObject({ ok: false, message: expect.stringContaining('caído') })
    expect(polled).toMatchObject({ ok: false, message: expect.stringContaining('caído') })
  })

  it('polls until the analysis ends and returns the suggestions in chunk order', async () => {
    const done = analysis('completed', [
      { id: '1', status: 'completed', suggestions: [{ id: 'b' }] },
      { id: '0', status: 'completed', suggestions: [{ id: 'a' }] }
    ])
    const result = await analyseNote(depsWith({ start: async () => analysis('running', []), poll: async () => done }), INPUT)
    expect(result).toEqual({ ok: true, suggestions: [{ id: 'a' }, { id: 'b' }] })
  })

  it('adds a notice when no suggestion came back or a chunk failed', async () => {
    const none = await analyseNote(depsWith({ start: async () => analysis('completed', [{ id: '0', status: 'completed' }]) }), INPUT)
    const failed = await analyseNote(depsWith({ start: async () => analysis('completed', [{ id: '0', status: 'failed', error: 'timeout' }]) }), INPUT)
    expect(none).toEqual({ ok: true, suggestions: [], notice: NO_SUGGESTIONS_MESSAGE })
    expect(failed).toMatchObject({ ok: true, notice: expect.stringContaining('timeout') })
  })
})
