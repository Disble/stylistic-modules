import { describe, expect, it } from 'vitest'
import { createFlow } from './flow'
import { done, last, setup, suggestion } from '../flowTest/flowTest.helpers'

/** The conflict text the spec fixes. */
const CONFLICT_TEXT = 'El texto cambió en el documento. No se modificó nada.'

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
  it('persists the checkpoint before changing the mark, then keeps the suggestion pending with the new text', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact', hasComment: true })
    const order: string[] = []
    s.ports.readMark = doc.readMark
    s.ports.updateMark = function (tag, _target, change) {
      const saved = JSON.parse(s.ledger.text as string)
      order.push('checkpoint ' + JSON.stringify(saved.entries[0].update) + ' ' + saved.entries[0].initialText + ' ' + saved.entries[0].review.kind)
      order.push('update ' + tag + ' ' + change.text + ' ' + change.comment)
      return doc.updateMark(tag, _target, change)
    }
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    order.length = 0
    const outcome = await flow.updateSuggestion!('s1', 'nuevo', 'author')
    expect(outcome).toEqual({ status: 'updated' })
    expect(order[0]).toBe('checkpoint {"from":"gato","to":"nuevo"} gato pending')
    expect(order[1]).toBe('update stylistic:track-change:s1 nuevo [estilo]\nPorque sí')
    const saved = JSON.parse(s.ledger.text as string).entries[0]
    expect(saved.suggestion.suggestedText).toBe('nuevo')
    expect(saved.initialText).toBe('gato')
    expect(saved.origin).toBe('author')
    expect(saved.update).toBeUndefined()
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

  it('reports a conflict without writing when the mark no longer has the text or original the card says', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro cambiado', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = function () { throw new Error('must not write') }
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const before = s.ledger.saved.length
    const outcome = await flow.updateSuggestion!('s1', 'nuevo', 'author')
    expect(outcome).toEqual({ status: 'conflict' })
    expect(doc.calls).toEqual(['readMark'])
    expect(s.ledger.saved.length).toBe(before)
    expect(JSON.parse(s.ledger.text as string).entries[0].suggestion.suggestedText).toBe('gato')
    expect(JSON.parse(s.ledger.text as string).entries[0].review).toEqual({ kind: 'pending' })
  })

  it('takes the document proposal when a conflict finds a known one, and writes nothing to the document', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    await flow.updateSuggestion!('s1', 'nuevo', 'alternative')
    doc.calls.length = 0
    // An external edit undoes the mark to the initial proposal while the card shows "nuevo".
    doc.reading.proposal = 'gato'
    doc.reading.originalText = 'perro'
    const outcome = await flow.updateSuggestion!('s1', 'otro', 'author')
    expect(outcome).toEqual({ status: 'conflict', text: 'gato' })
    expect(doc.calls).toEqual(['readMark'])
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('gato')
    expect(entry.initialText).toBeUndefined()
    expect(entry.origin).toBeUndefined()
    expect(entry.update).toBeUndefined()
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
  })

  it('covers Ctrl+Z after an update: the mark proposing the previous text is a conflict', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    await flow.updateSuggestion!('s1', 'nuevo', 'author')
    // Ctrl+Z in Word took the mark back to the initial proposal while the card still shows "nuevo".
    doc.calls.length = 0
    doc.reading.proposal = 'gato'
    const outcome = await flow.updateSuggestion!('s1', 'otro', 'author')
    expect(outcome).toEqual({ status: 'conflict', text: 'gato' })
    expect(JSON.parse(s.ledger.text as string).entries[0].update).toBeUndefined()
    expect(doc.calls.length).toBe(1)
  })

  it('reports a failure when the operation throws, keeps the card text and leaves no checkpoint', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = function () {
      return Promise.resolve({ ...doc.reading, present: doc.reading.proposal !== undefined })
    }
    s.ports.apply = function (target, change, meta, tracked) {
      s.applied.push({ target, change, meta, tracked })
      doc.reading.present = true
      doc.reading.proposal = change.text
      return Promise.resolve()
    }
    // A failed mark write: the mark is put back to "gato" before reporting the failure.
    s.ports.updateMark = function () {
      doc.reading.present = false
      doc.reading.proposal = undefined
      return Promise.reject(new Error('Word no respondió'))
    }
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const outcome = await flow.updateSuggestion!('s1', 'nuevo', 'author')
    expect(outcome).toEqual({ status: 'failed' })
    expect(doc.reading.proposal).toBe('gato')
    expect(doc.reading.present).toBe(true)
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('gato')
    expect(entry.update).toBeUndefined()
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

describe('reading the mark before accepting or rejecting', () => {
  it('refuses accept when the document no longer shows the proposal the card has, and takes a known proposal', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    await flow.updateSuggestion!('s1', 'nuevo', 'author')
    doc.reading.proposal = 'gato'
    doc.calls.length = 0
    await expect(flow.resolve('s1', 'accept')).rejects.toThrow(CONFLICT_TEXT)
    expect(doc.calls).toEqual(['readMark'])
    expect(s.calls.some(function (call) { return call.indexOf('resolveChange') === 0 || call.indexOf('feedback') === 0 })).toBe(false)
    expect(last(s).items[0]?.status).toBe('marked')
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
  })

  const partialSuggestion = suggestion('s1', 'El perro grande corre', 'perro', 'Un *gato* grande')
  const partialTarget = { paragraph: 0, text: 'perro grande', occurrence: 0, occurrences: 1 }
  const partialTag = 'stylistic:track-change:s1'

  it('accepts and rejects unchanged suggestions without reading, even with document text different from the anchor and partial Markdown', async function () {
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

  it('changes, accepts and restores a suggestion whose document text differs from the anchor and whose proposal has partial Markdown', async function () {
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
    expect(entry.update).toBeUndefined()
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
})

describe('correction round regressions', () => {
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

  it('aborts before changing the mark and rolls back memory when the checkpoint cannot be saved', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const before = s.ledger.text
    s.ports.ledger.save = function () { return Promise.reject(new Error('disk full')) }
    expect(await flow.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'failed' })
    expect(doc.calls).toEqual(['readMark'])
    expect(s.ledger.text).toBe(before)
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
    expect(last(s).items[0]?.initialText).toBeUndefined()
  })

  it('returns failed and keeps the checkpoint recoverable when the final ledger save fails', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
    s.ports.readMark = doc.readMark
    s.ports.updateMark = doc.updateMark
    const flow = createFlow(s.ports)
    await flow.analyze('general')
    const save = s.ports.ledger.save
    let calls = 0
    s.ports.ledger.save = function (text) {
      calls++
      if (calls === 2) return Promise.reject(new Error('disk full'))
      return save(text)
    }
    expect(await flow.updateSuggestion!('s1', 'nuevo', 'author')).toEqual({ status: 'failed' })
    expect(doc.calls).toContain('updateMark stylistic:track-change:s1 nuevo')
    const persisted = JSON.parse(s.ledger.text as string).entries[0]
    expect(persisted.update).toEqual({ from: 'gato', to: 'nuevo' })
    expect(persisted.suggestion.suggestedText).toBe('gato')
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
    const reopened = setup()
    reopened.ledger.text = s.ledger.text
    reopened.ledger.tags = ['stylistic:track-change:s1']
    reopened.ports.readMark = function () { return Promise.resolve({ present: true, proposal: 'nuevo', originalText: 'perro', original: 'intact' }) }
    const recovery = createFlow(reopened.ports)
    expect(await recovery.restore()).toBe(true)
    expect(last(reopened).items[0]?.suggestion.suggestedText).toBe('nuevo')
    expect(last(reopened).items[0]?.initialText).toBe('gato')
  })

  it('refuses unknown proposals and missing marks on accept and reject after an author change, with no resolution or feedback', async function () {
    const actions: ('accept' | 'reject')[] = ['accept', 'reject']
    const readings: Reading[] = [
      { present: true, proposal: 'esmeralda', originalText: 'perro', original: 'intact' },
      { present: false, original: 'intact' }
    ]
    for (let a = 0; a < actions.length; a++) {
      for (let r = 0; r < readings.length; r++) {
        const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
        const doc = documentMark({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' })
        s.ports.readMark = doc.readMark
        s.ports.updateMark = doc.updateMark
        const flow = createFlow(s.ports)
        await flow.analyze('general')
        await flow.updateSuggestion!('s1', 'turquesa', 'author')
        const reading = readings[r] as Reading
        doc.reading.present = reading.present
        doc.reading.original = reading.original
        if (reading.proposal === undefined) delete doc.reading.proposal
        else doc.reading.proposal = reading.proposal
        if (reading.originalText === undefined) delete doc.reading.originalText
        else doc.reading.originalText = reading.originalText
        s.calls.length = 0
        await expect(flow.resolve('s1', actions[a] as 'accept' | 'reject')).rejects.toThrow(CONFLICT_TEXT)
        expect(s.calls.some(function (call) { return call.indexOf('resolveChange') === 0 || call.indexOf('feedback') === 0 })).toBe(false)
        expect(last(s).items[0]?.status).toBe('marked')
        expect(last(s).items[0]?.suggestion.suggestedText).toBe('turquesa')
        expect(JSON.parse(s.ledger.text as string).entries[0].review).toEqual({ kind: 'pending' })
      }
    }
  })
})

describe('recovery of an interrupted update', () => {
  const tags = ['stylistic:track-change:s1']

  function recovering(reading: Reading, extra: { [key: string]: unknown } = {}) {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    s.ledger.text = storedReview({ initialText: 'gato', origin: 'author', update: { from: 'gato', to: 'nuevo' }, ...extra })
    s.ledger.tags = tags.slice()
    s.ports.readMark = function () { return Promise.resolve({ ...reading }) }
    s.ports.apply = function (target, change, meta, tracked) {
      s.applied.push({ target, change, meta, tracked })
      return Promise.resolve()
    }
    const flow = createFlow(s.ports)
    return { s, flow }
  }

  it('finish: the mark already proposes the new text', async function () {
    const { s, flow } = recovering({ present: true, proposal: 'nuevo', originalText: 'perro', original: 'intact' })
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('nuevo')
    expect(entry.initialText).toBe('gato')
    expect(entry.update).toBeUndefined()
    expect(last(s).items[0]?.status).toBe('marked')
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('nuevo')
    const saves = s.ledger.saved.length
    expect(await flow.restore()).toBe(true)
    expect(s.ledger.saved.length).toBe(saves)
  })

  it('undo: the mark still proposes the old text', async function () {
    const { s, flow } = recovering({ present: true, proposal: 'gato', originalText: 'perro', original: 'intact' }, { initialText: undefined, origin: undefined })
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('gato')
    expect(entry.initialText).toBeUndefined()
    expect(entry.update).toBeUndefined()
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
    const saves = s.ledger.saved.length
    expect(await flow.restore()).toBe(true)
    expect(s.ledger.saved.length).toBe(saves)
  })

  it('put-back: the mark is missing and the original is intact at its proven place', async function () {
    const { s, flow } = recovering({ present: false, original: 'intact' }, { initialText: undefined, origin: undefined })
    s.ledger.tags = []
    s.ports.apply = function (target, change, meta, tracked) {
      s.applied.push({ target, change, meta, tracked })
      s.ledger.tags.push(change.tag)
      return Promise.resolve()
    }
    expect(await flow.restore()).toBe(true)
    expect(s.applied.length).toBe(1)
    expect(s.applied[0]?.change).toEqual({ kind: 'replace', text: 'gato', comment: '[estilo]\nPorque sí', tag: 'stylistic:track-change:s1' })
    expect(s.applied[0]?.target).toEqual({ paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 })
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.suggestion.suggestedText).toBe('gato')
    expect(entry.update).toBeUndefined()
    expect(last(s).items[0]?.status).toBe('marked')
    expect(last(s).items[0]?.suggestion.id).toBe('s1')
    expect(last(s).items[0]?.suggestion.suggestedText).toBe('gato')
    const saved = s.ledger.saved.length
    s.applied.length = 0
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    expect(s.ledger.saved.length).toBe(saved)
  })

  it('conflict: the mark is missing and the original changed', async function () {
    const { s, flow } = recovering({ present: false, original: 'changed' }, { initialText: undefined, origin: undefined })
    s.ledger.tags = []
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    expect(s.calls.some(function (c) { return c.indexOf('resolveChange') === 0 || c.indexOf('updateMark') === 0 || c.indexOf('feedback') === 0 })).toBe(false)
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.update).toBeUndefined()
    expect(entry.review).toEqual({ kind: 'closed', status: 'proposal-conflict' })
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBe(CONFLICT_TEXT)
    const saves = s.ledger.saved.length
    expect(saves).toBeGreaterThan(0)
    expect(await flow.restore()).toBe(true)
    expect(s.ledger.saved.length).toBe(saves)
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBeUndefined()
  })

  it('conflict: the mark is missing and the place is unknown', async function () {
    const { s, flow } = recovering({ present: false, original: 'unknown' }, { initialText: undefined, origin: undefined })
    s.ledger.tags = []
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    expect(s.calls.some(function (c) { return c.indexOf('resolveChange') === 0 || c.indexOf('updateMark') === 0 || c.indexOf('feedback') === 0 })).toBe(false)
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.update).toBeUndefined()
    expect(entry.review).toEqual({ kind: 'closed', status: 'proposal-conflict' })
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBe(CONFLICT_TEXT)
    const saves = s.ledger.saved.length
    expect(saves).toBeGreaterThan(0)
    expect(await flow.restore()).toBe(true)
    expect(s.ledger.saved.length).toBe(saves)
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBeUndefined()
  })

  it('conflict: the mark proposes something else', async function () {
    const { s, flow } = recovering({ present: true, proposal: 'otra', originalText: 'perro', original: 'intact' })
    expect(await flow.restore()).toBe(true)
    expect(s.applied).toEqual([])
    expect(s.calls.some(function (c) { return c.indexOf('resolveChange') === 0 || c.indexOf('updateMark') === 0 || c.indexOf('feedback') === 0 })).toBe(false)
    const entry = JSON.parse(s.ledger.text as string).entries[0]
    expect(entry.update).toBeUndefined()
    expect(entry.review).toEqual({ kind: 'closed', status: 'proposal-conflict' })
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBe(CONFLICT_TEXT)
    const saves = s.ledger.saved.length
    expect(saves).toBeGreaterThan(0)
    expect(await flow.restore()).toBe(true)
    expect(s.ledger.saved.length).toBe(saves)
    expect(last(s).items[0]?.status).toBe('closed')
    expect(last(s).items[0]?.message).toBe(CONFLICT_TEXT)
    expect(last(s).items[0]?.updateNotice).toBeUndefined()
  })

  it('loads a stored review written by today\'s plugin and can update it afterwards', async function () {
    const s = setup({}, done([suggestion('s1', 'El perro corre rápido', 'perro', 'gato')]))
    s.ledger.text = storedReview()
    s.ledger.tags = tags.slice()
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
