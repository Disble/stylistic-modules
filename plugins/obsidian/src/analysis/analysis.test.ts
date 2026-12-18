import { describe, expect, it } from 'vitest'
import type { Hub, HubAnalysis } from '@stylistic/hub-client'
import { ANALYSIS_CANCELLED_MESSAGE, EMPTY_DOCUMENT_MESSAGE, HUB_NOT_READY_MESSAGE, NO_SUGGESTIONS_MESSAGE, buildCancelFailedMessage } from '@stylistic/design'
import { UNREACHABLE } from '@stylistic/hub-client'
import { HubNotProven } from '../hubNotProven/hubNotProven'
import { analyseNote, resumeAnalysis } from './analysis'
import { NO_MODEL_MESSAGE } from './analysis.constants'
import type { AnalysisDeps } from './analysis.types'

/** An analysis as the hub returns it, with the given chunks. */
function analysis(status: string, chunks: Array<{ id: string; status: string; suggestions?: unknown[]; error?: string }>): HubAnalysis {
  return { id: 'an-1', status, chunks: chunks.map((chunk) => ({ suggestions: [], ...chunk })) } as unknown as HubAnalysis
}

/** Dependencies whose hub answers as told; `wait` does not wait. */
function depsWith(hub: Partial<Hub>): AnalysisDeps {
  return { hub: { status: async () => ({ ready: true }), ...hub } as Hub, wait: async () => undefined, cancelled: () => false }
}

/** A note to analyse. */
const INPUT = { documentId: 'doc-1', genre: 'general', text: 'El viaje fue largo.\n' } as const

describe('what the hub reports while the analysis runs', () => {
  it('hands every reading of the analysis to the reporter: the one the start answered and each poll', async () => {
    const readings: string[] = []
    const running = { ...analysis('running', []), progress: { pass: 'correction', section: 'reading' }, profile: 'pending' } as unknown as HubAnalysis
    const done = { ...analysis('completed', []), progress: null, profile: 'updated' } as unknown as HubAnalysis
    const deps = { ...depsWith({ start: async () => running, poll: async () => done }), report: (reading: HubAnalysis) => void readings.push(`${reading.id}:${reading.profile}`) }
    await analyseNote(deps, INPUT)
    expect(readings).toEqual(['an-1:pending', 'an-1:updated'])
  })

  it('reports the readings of an analysis that is read again too', async () => {
    const readings: string[] = []
    const deps = { ...depsWith({ poll: async () => analysis('completed', []) }), report: (reading: HubAnalysis) => void readings.push(reading.status) }
    await resumeAnalysis(deps, 'an-1')
    expect(readings).toEqual(['completed'])
  })
})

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
    expect(started).toMatchObject({ ok: false, message: expect.stringContaining('caído'), retry: { kind: 'analysis' } })
    expect(polled).toMatchObject({ ok: false, message: expect.stringContaining('caído'), retry: { kind: 'query', analysisId: 'an-1' } })
  })

  it('shows its own Spanish message, not the hub English text, when the hub has no model chosen', async () => {
    const noModel = async (): Promise<HubAnalysis> => Promise.reject(Object.assign(new Error('Choose an AI provider and a model in the Stylistic Hub first.'), { status: 409, code: 'no_model' }))
    const result = await analyseNote(depsWith({ start: noModel }), INPUT)
    expect(result).toMatchObject({ ok: false, message: 'Elige un proveedor de IA y un modelo en Stylistic Hub.', retry: { kind: 'analysis' } })
    expect(NO_MODEL_MESSAGE).toBe('Elige un proveedor de IA y un modelo en Stylistic Hub.')
  })

  it('says the hub cannot be reached, never that a token is invalid, when the identity proof fails at the start', async () => {
    const result = await analyseNote(depsWith({ start: async () => Promise.reject(new HubNotProven()) }), INPUT)
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(new RegExp(`^${UNREACHABLE}`)) })
    expect(JSON.stringify(result)).not.toMatch(/token/i)
  })

  it('offers no retry when the note is empty or the hub is not ready', async () => {
    expect(await analyseNote(depsWith({}), { ...INPUT, text: '  \n' })).not.toHaveProperty('retry')
    expect(await analyseNote(depsWith({ status: async () => ({ ready: false }) }), INPUT)).not.toHaveProperty('retry')
  })

  it('sends the note title to the hub with the text', async () => {
    const bodies: unknown[] = []
    const start = async (_id: string, body: unknown): Promise<HubAnalysis> => (bodies.push(body), analysis('completed', []))
    await analyseNote(depsWith({ start }), { ...INPUT, title: 'Mi nota' })
    await analyseNote(depsWith({ start }), INPUT)
    expect(bodies[0]).toMatchObject({ title: 'Mi nota' })
    expect(bodies[1]).not.toHaveProperty('title')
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
    const partial = await analyseNote(depsWith({ start: async () => analysis('completed', [{ id: '0', status: 'completed', suggestions: [{ id: 'a' }] }, { id: '1', status: 'failed', error: 'timeout' }]) }), INPUT)
    expect(none).toEqual({ ok: true, suggestions: [], notice: NO_SUGGESTIONS_MESSAGE })
    expect(partial).toMatchObject({ ok: true, suggestions: [{ id: 'a' }], notice: expect.stringContaining('timeout') })
  })

  it('is a failure that can be retried when every chunk failed and nothing came back', async () => {
    const failed = await analyseNote(depsWith({ start: async () => analysis('completed', [{ id: '0', status: 'failed', error: 'timeout' }]) }), INPUT)
    expect(failed).toMatchObject({ ok: false, message: expect.stringContaining('timeout'), retry: { kind: 'analysis' } })
  })
})

describe('resumeAnalysis', () => {
  it('asks again for the same analysis without sending the text and returns its suggestions', async () => {
    const asked: string[] = []
    const done = analysis('completed', [{ id: '0', status: 'completed', suggestions: [{ id: 'a' }] }])
    const result = await resumeAnalysis(depsWith({ poll: async (id) => (asked.push(id), done) }), 'an-1')
    expect(asked).toEqual(['an-1'])
    expect(result).toEqual({ ok: true, suggestions: [{ id: 'a' }] })
  })

  it('can fail to be asked again and then offers to ask once more', async () => {
    const result = await resumeAnalysis(depsWith({ poll: async () => Promise.reject(new Error('caído')) }), 'an-1')
    expect(result).toMatchObject({ ok: false, retry: { kind: 'query', analysisId: 'an-1' } })
  })
})

describe('cancelling an analysis', () => {
  it('stops reading a running analysis, tells the hub to cancel it and says it was cancelled', async () => {
    const cancelled: string[] = []
    const deps = { ...depsWith({ start: async () => analysis('running', []), cancel: async (id) => void cancelled.push(id) }), cancelled: () => true }
    expect(await analyseNote(deps, INPUT)).toEqual({ ok: false, message: ANALYSIS_CANCELLED_MESSAGE })
    expect(cancelled).toEqual(['an-1'])
  })

  it('says the hub could not cancel it, without offering a retry', async () => {
    const deps = { ...depsWith({ start: async () => analysis('running', []), cancel: async () => Promise.reject(new Error('caído')) }), cancelled: () => true }
    expect(await analyseNote(deps, INPUT)).toEqual({ ok: false, message: buildCancelFailedMessage('caído') })
  })

  it('does not cancel an analysis that already ended', async () => {
    const done = analysis('completed', [{ id: '0', status: 'completed', suggestions: [{ id: 'a' }] }])
    const deps = { ...depsWith({ start: async () => done }), cancelled: () => true }
    expect(await analyseNote(deps, INPUT)).toEqual({ ok: true, suggestions: [{ id: 'a' }] })
  })
})
