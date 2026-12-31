import { describe, expect, it } from 'vitest'
import { createFlow } from './flow'
import { done, last, setup, suggestion } from '../flowTest/flowTest.helpers'

/** A mark reading as the Word port returns it. */
interface Reading {
  present: boolean
  proposal?: string
  originalText?: string
  original: 'intact' | 'changed' | 'unknown'
  hasComment?: boolean
}

/** The document mark state a fake Word port reads and writes. */
function documentMark(initial: Reading) {
  const reading: Reading = { ...initial }
  const calls: string[] = []
  return {
    reading: reading,
    calls: calls,
    readMark: function () {
      calls.push('readMark')
      return Promise.resolve({ ...reading })
    },
    updateMark: function (tag: string, _target: unknown, change: { text?: string; comment?: string }) {
      calls.push('updateMark ' + tag + ' ' + (change.text === undefined ? '' : change.text) + (change.comment ? ' comment' : ''))
      reading.present = true
      reading.proposal = change.text === undefined ? '' : change.text
      reading.original = 'intact'
      return Promise.resolve()
    }
  }
}

/** A pending marked suggestion as today's plugin stores it in the ledger. */
function storedReview(extra: { [key: string]: unknown } = {}): string {
  const entry: { [key: string]: unknown } = {
    analysisId: 'a1',
    recordedAt: '2026-01-01T00:00:00.000Z',
    isSelection: false,
    suggestion: suggestion('s1', 'El perro corre rápido', 'perro', 'gato'),
    review: { kind: 'pending' },
    tracked: false,
    target: { paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 }
  }
  for (const key in extra) entry[key] = extra[key]
  return JSON.stringify({ schemaVersion: 1, entries: [entry] })
}

describe('updating a pending suggestion', () => {
  it('changes the proposal in one host write, keeping the suggestion pending and the comment', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact', hasComment: true })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    doc.calls.length = 0
    const outcome = await flow.updateSuggestion!('s1', 'nuevo', 'author')
    expect(outcome).toEqual({ status: 'updated' })
    expect(doc.calls).toEqual(['readMark', 'updateMark stylistic:track-change:s1 nuevo comment'])
    const saved = JSON.parse(s.ledger.text as string).entries[0]
    expect(saved.suggestion.suggestedText).toBe('nuevo')
    expect(saved.initialText).toBe('gato')
    expect(saved.origin).toBe('author')
    expect(saved.review).toEqual({ kind: 'pending' })
    expect(saved.target).toEqual({ paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 })
    expect(last(s).items[0]?.status).toBe('marked')
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('nuevo')
    expect(last(s).items[0]?.initialText).toBe('gato')
    expect(s.calls.filter(function (call) { return call.indexOf('feedback') === 0 || call.indexOf('resolveChange') === 0 })).toEqual([])
  })

  it('keeps the alternative origin when an alternative is edited later', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    await flow.updateSuggestion!('s1', 'turquesa', 'alternative')
    expect(JSON.parse(s.ledger.text as string).entries[0].origin).toBe('alternative')
    await flow.updateSuggestion!('s1', 'esmeralda', 'author')
    expect(JSON.parse(s.ledger.text as string).entries[0].origin).toBe('alternative')
    expect(JSON.parse(s.ledger.text as string).entries[0].initialText).toBe('gato')
  })

  it('removes initialText and origin when the initial proposal comes back', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    await flow.updateSuggestion!('s1', 'nuevo', 'author')
    await flow.updateSuggestion!('s1', 'gato', 'author')
    const saved = JSON.parse(s.ledger.text as string).entries[0]
    expect(saved.suggestion.suggestedText).toBe('gato')
    expect(saved.initialText).toBeUndefined()
    expect(saved.origin).toBeUndefined()
  })

  it('reports failed when Word cannot replace the mark and leaves the card and ledger as they were', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = function () { return Promise.reject(new Error('Word no respondió')) }
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const before = s.ledger.text
    const outcome = await flow.updateSuggestion!('s1', 'nuevo', 'author')
    expect(outcome).toEqual({ status: 'failed' })
    expect(doc.calls).toEqual(['readMark'])
    expect(doc.reading.proposal).toBe('gato')
    expect(s.ledger.text).toBe(before)
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
  })

  it('refuses to edit a comment-only card or a tracked card, without reading or writing', async function () {
    const comment = setup({}, done([suggestion('c1', 'Segunda frase.', 'Segunda')]))
    const doc = documentMark({ present: true, originalText: 'Segunda', original: 'intact' })
    comment.ports.readMark = doc.readMark
    comment.ports.updateMark = function () { throw new Error('must not write') }
    const flowComment = createFlow(comment.ports)
    await flowComment.analyze('general')
    expect(await flowComment.updateSuggestion!('c1', 'Otra', 'author')).toEqual({ status: 'failed' })
    expect(doc.calls).toEqual([])

    const tracked = setup({ isTrackingOn: function () { return Promise.resolve(true) } }, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    tracked.ports.readMark = doc.readMark
    tracked.ports.updateMark = function () { throw new Error('must not write') }
    const flowTracked = createFlow(tracked.ports)
    await flowTracked.analyze('general')
    expect(await flowTracked.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'failed' })
    expect(doc.calls).toEqual([])
  })
})

describe('accepting and rejecting a pending suggestion', () => {
  const partialSuggestion = suggestion('s1', 'El perro grande corre', 'perro', 'Un *gato* grande')
  const partialTarget = { paragraph: 0, text: 'perro grande', occurrence: 0, occurrences: 1 }
  const partialTag = 'stylistic:track-change:s1'

  it('accepts and rejects without reading the mark or refusing a different one, and reports the current card proposal', async function () {
    const actions: ('accept' | 'reject')[] = ['accept', 'reject']
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i] as 'accept' | 'reject'
      const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
      const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact', hasComment: true })
      s.ports.readMark = doc.readMark
      s.ports.updateMark = doc.updateMark
      let feedback: unknown[] = []
      s.ports.hub.feedback = function (id, sent, comment, proposal, consulted) {
        feedback = [id, sent, comment, proposal, consulted]
        return Promise.resolve()
      }
      const flow = createFlow(s.ports)
      await flow.analyze('general')
      await flow.updateSuggestion!('s1', 'nuevo', 'alternative')
      // Word shows another proposal after a manual edit or an undo: the panel settles whatever is there.
      doc.reading.proposal = 'esmeralda'
      doc.calls.length = 0
      s.calls.length = 0
      await flow.resolve('s1', action)
      expect(doc.calls).toEqual([])
      expect(s.calls).toContain('resolveChange stylistic:track-change:s1 ' + action)
      expect(last(s).items[0]?.status).toBe(action === 'accept' ? 'accepted' : 'rejected')
      expect(feedback).toEqual(['s1', action, undefined, { text: 'nuevo', origin: 'alternative' }, undefined])
      const entry = JSON.parse(s.ledger.text as string).entries[0]
      expect(entry.review).toEqual({ kind: 'resolved', action: action })
    }
  })

  it('accepts and rejects unchanged suggestions without reading the mark, even with a different document text and partial Markdown', async function () {
    const actions: ('accept' | 'reject')[] = ['accept', 'reject']
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i] as 'accept' | 'reject'
      const s = setup()
      s.ledger.text = storedReview({ suggestion: partialSuggestion, target: partialTarget })
      s.ledger.tags = [partialTag]
      let reads = 0
      s.ports.readMark = function () {
        reads++
        return Promise.resolve({ present: false, original: 'unknown' })
      }
      const flow = createFlow(s.ports)
      await flow.restore()
      await flow.resolve('s1', action)
      expect(reads).toBe(0)
      expect(s.calls).toContain('resolveChange ' + partialTag + ' ' + action)
      expect(last(s).items[0]?.status).toBe(action === 'accept' ? 'accepted' : 'rejected')
    }
  })

  it('changes, reads the current proposal into feedback, restores and accepts a suggestion with partial Markdown', async function () {
    const s = setup()
    s.ledger.text = storedReview({ suggestion: partialSuggestion, target: partialTarget })
    s.ledger.tags = [partialTag]
    const doc = documentMark({ present: true, proposal: 'Un *gato* grande', originalText: 'perro grande', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.restore()
    expect(await flow.updateSuggestion!('s1', 'Un *gato* veloz', 'author')).toEqual({ status: 'updated' })
    let entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('Un *gato* veloz')
    expect(entry.initialText).toBe('Un *gato* grande')
    expect(doc.calls).toContain('updateMark ' + partialTag + ' Un *gato* veloz')
    expect(await flow.updateSuggestion!('s1', 'Un *gato* grande', 'author')).toEqual({ status: 'updated' })
    entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('Un *gato* grande')
    expect(entry.initialText).toBeUndefined()
    expect(await flow.updateSuggestion!('s1', 'Un *gato* ligero', 'author')).toEqual({ status: 'updated' })
    await flow.resolve('s1', 'accept')
    expect(s.calls).toContain('resolveChange ' + partialTag + ' accept')
    expect(last(s).items[0]?.status).toBe('accepted')
  })

  it('keeps consulted as data across reopening and reports it with the current proposal in feedback', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    flow.noteConsulted!('s1')
    const afterFirst = s.ledger.saved.length
    flow.noteConsulted!('s1')
    expect(s.ledger.saved.length).toBe(afterFirst)
    expect(JSON.parse(s.ledger.text as string).entries[0].consulted).toBe(true)

    const reopened = setup()
    reopened.ledger.text = s.ledger.text
    reopened.ledger.tags = ['stylistic:track-change:s1']
    let feedback: unknown[] = []
    reopened.ports.hub.feedback = function (id, action, comment, proposal, consulted) {
      feedback = [id, action, comment, proposal, consulted]
      return Promise.resolve()
    }
    const reopenedFlow = createFlow(reopened.ports)
    expect(await reopenedFlow.restore()).toBe(true)
    expect(await reopenedFlow.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'updated' })
    await reopenedFlow.resolve('s1', 'accept')
    expect(feedback).toEqual(['s1', 'accept', undefined, { text: 'nuevo', origin: 'author' }, true])
    expect(JSON.parse(reopened.ledger.text as string).entries[0]).toMatchObject({ consulted: true, initialText: 'gato', origin: 'author' })
  })

  it('keeps the review identity when its proposal changes', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const reviewId = last(s).reviewId
    expect(reviewId).toBeDefined()
    expect(await flow.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'updated' })
    expect(last(s).reviewId).toBe(reviewId)
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('nuevo')
  })

  it('loads a stored review written by today\'s plugin and can update it afterwards', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    s.ledger.text = storedReview()
    s.ledger.tags = ['stylistic:track-change:s1']
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    expect(last(s).items[0]?.status).toBe('marked')
    expect(last(s).items[0]?.initialText).toBeUndefined()
    expect(last(s).items[0]?.origin).toBeUndefined()
    expect(await flow.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'updated' })
    expect(JSON.parse(s.ledger.text as string).entries[0].initialText).toBe('gato')
  })
})
