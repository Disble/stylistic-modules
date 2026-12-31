import type { FlowState, Ports } from '../flow/flow.types'
import type { HubAnalysis } from '@stylistic/hub-client'
import type { ApplyFailureBody, HubChunk, HubSuggestion } from '../domain/hubWire/hubWire.types'
import { PARAGRAPHS } from './flowTest.constants'
import { resolveSubtype } from '../domain/subtype/subtype'
import type { MarkReading } from '../word/word.types'
import type { Setup } from './flowTest.types'

/** Builds a suggestion for the tests. */
export function suggestion(id: string, context: string, anchor: string, suggestedText?: string): HubSuggestion {
  const base = { id: id, context: context, anchor: anchor, justification: 'Porque sí', category: 'estilo' as const, severity: 'low' as const }
  if (suggestedText === undefined) return { ...base, type: 'comment-only' }
  return { ...base, type: 'track-change', suggestedText: suggestedText }
}

/** Builds a hub analysis with a status. */
export function analysis(status: HubAnalysis['status'], chunks: HubChunk[], progress: HubAnalysis['progress'] = null): HubAnalysis {
  return { id: 'a1', documentId: 'd', status: status, chunks: chunks, progress: progress, profile: 'pending', createdAt: '2026-01-01T00:00:00.000Z' }
}

/** A completed analysis with the suggestions. */
export function done(suggestions: HubSuggestion[]): HubAnalysis {
  return analysis('completed', [{ id: '0', status: 'completed', suggestions: suggestions, dropped: 0 }])
}

/** Two suggestions in the first paragraph. */
export function twoSuggestions(): HubSuggestion[] {
  return [
    suggestion('s1', 'El perro corre rápido', 'perro', 'gato'),
    suggestion('s2', 'y muy rápido.', 'rápido', 'veloz')
  ]
}

/** Builds a flow with fake ports. */
export function setup(overrides: Partial<Ports> = {}, result: HubAnalysis = done(twoSuggestions()), docs: string[][] = [PARAGRAPHS]): Setup {
  const states: FlowState[] = []
  const calls: string[] = []
  const applied: Setup['applied'] = []
  const waits: number[] = []
  const reports: ApplyFailureBody[] = []
  const ledger: Setup['ledger'] = { text: undefined, tags: [], saved: [] }
  const switches = { insertWordComments: true, reportApplyFailures: true }
  let reads = 0
  const marks: { [tag: string]: MarkReading } = {}
  function suggestionOf(id: string): { id: string; type: string; anchor: string; suggestedText?: string } | undefined {
    let list: { id: string; type: string; anchor: string; suggestedText?: string }[] = []
    for (let c = 0; c < result.chunks.length; c++) {
      const chunk = result.chunks[c] as { suggestions?: { id: string; type: string; anchor: string; suggestedText?: string }[] }
      if (chunk.suggestions) list = list.concat(chunk.suggestions)
    }
    return list.filter(function (item) { return item.id === id })[0]
  }
  function readingFor(tag: string): MarkReading | undefined {
    if (marks[tag]) return marks[tag]
    const item = suggestionOf(tag.slice(tag.lastIndexOf(':') + 1))
    if (!item) return undefined
    if (item.type === 'comment-only') return { present: true, originalText: item.anchor, original: 'intact', hasComment: false }
    const subtype = resolveSubtype(item as never)
    const proposal = subtype.kind === 'bold' || subtype.kind === 'italic' ? item.anchor : (item.suggestedText || '')
    return { present: true, proposal: proposal, originalText: item.anchor, original: 'intact', hasComment: false }
  }
  const ports: Ports = {
    hub: {
      status: function () {
        calls.push('status')
        return Promise.resolve({ ready: true, version: '1.3.0' })
      },
      start: function () {
        calls.push('start')
        return Promise.resolve(result)
      },
      poll: function () {
        calls.push('poll')
        return Promise.resolve(result)
      },
      cancel: function () {
        calls.push('cancel')
        return Promise.resolve()
      },
      feedback: function (id, action, comment, proposal, consulted) {
        calls.push('feedback ' + id + ' ' + action + (comment !== undefined ? ' ' + comment : '') + (proposal ? ' proposal=' + proposal.text + ':' + proposal.origin : '') + (consulted ? ' consulted' : ''))
        return Promise.resolve()
      },
      canInquire: function () { return Promise.resolve(false) },
      inquiryAvailability: function () { return Promise.resolve({ available: false, progress: false }) },
      inquiryProgress: function () { return Promise.resolve({ steps: [] }) },
      inquire: function () {
        return Promise.reject(new Error('The analysis flow asks no questions'))
      },
      preferences: function () {
        return Promise.resolve({ correctionInstructions: null, correctionInstructionsMaxLength: 4000 })
      },
      savePreferences: function () {
        return Promise.resolve({ correctionInstructions: null, correctionInstructionsMaxLength: 4000 })
      },
      reportApplyFailure: function (body) {
        reports.push(body)
        return Promise.resolve()
      }
    },
    readDocument: function () {
      const texts = docs[Math.min(reads, docs.length - 1)] as string[]
      reads++
      return Promise.resolve(texts.map(function (text) { return { text: text, indented: false } }))
    },
    settings: function () {
      return switches
    },
    diagnostics: function () {
      return { addinVersion: '0.1.0', platform: 'PC', version: '16.0' }
    },
    ledger: {
      load: function () {
        return Promise.resolve(ledger.text)
      },
      save: function (text) {
        ledger.saved.push(text)
        ledger.text = text
        return Promise.resolve()
      },
      tags: function () {
        return Promise.resolve(ledger.tags)
      }
    },
    readSelection: function () {
      return Promise.resolve(undefined)
    },
    documentId: function () {
      return Promise.resolve('11111111-1111-4111-8111-111111111111')
    },
    documentTitle: function () {
      return 'Libro'
    },
    isTrackingOn: function () {
      calls.push('isTrackingOn')
      return Promise.resolve(false)
    },
    apply: function (target, change, meta, tracked) {
      applied.push({ target: target, change: change, meta: meta, tracked: tracked })
      if (!tracked) {
        marks[change.tag] = { present: true, proposal: change.kind === 'replace' ? (change.text === undefined ? '' : change.text) : undefined, originalText: target.text, original: 'intact', hasComment: change.comment !== undefined }
      }
      return Promise.resolve()
    },
    readMark: function (tag, _target, tracked) {
      if (tracked) return Promise.resolve({ present: false, original: 'unknown' })
      const reading = readingFor(tag)
      if (reading) return Promise.resolve({ ...reading })
      return Promise.resolve({ present: false, original: 'unknown' })
    },
    updateMark: function (tag, target, change) {
      marks[tag] = { present: true, proposal: change.kind === 'replace' ? (change.text === undefined ? '' : change.text) : undefined, originalText: target.text, original: 'intact', hasComment: change.comment !== undefined }
      calls.push('updateMark ' + tag)
      return Promise.resolve()
    },
    resolveChange: function (tag, action) {
      calls.push('resolveChange ' + tag + ' ' + action)
      delete marks[tag]
      return Promise.resolve()
    },
    reveal: function (tag, target) {
      calls.push('reveal ' + tag + ' ' + target.text + '#' + target.occurrence)
      return Promise.resolve()
    },
    wait: function (ms) {
      waits.push(ms)
      return Promise.resolve()
    },
    now: function () {
      return new Date('2026-12-16T12:00:00Z')
    },
    onState: function (state) {
      states.push(state)
    }
  }
  for (const key in overrides) (ports as unknown as Record<string, unknown>)[key] = (overrides as Record<string, unknown>)[key]
  return { ports: ports, states: states, calls: calls, applied: applied, waits: waits, reports: reports, ledger: ledger, switches: switches }
}

/** The last state the flow published. */
export function last(s: Setup): FlowState {
  return s.states[s.states.length - 1] as FlowState
}
