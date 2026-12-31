// The analysis flow of the pane. Every dependency comes in through `Ports`, so it runs under test with fakes;
// there is no DOM here. Stages: check the hub, read the document, send it, poll, place the suggestions, mark them.
import type { Item } from '../domain/item/item.types'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import { serializeLedger, recordAnalysis, parseLedger, reconcile, discard, reinstate, recordResolutionRequest, recordResolution } from '../domain/ledger/ledger'
import type { LedgerEntry, DiscardedEntry } from '../domain/ledger/ledger.types'
import { buildAnalysisText } from '@stylistic/core'
import type { HubAnalysis } from '@stylistic/hub-client'
import { buildApplyFailureBody } from '../domain/diagnostics/diagnostics'
import { collectSuggestions, describeFailures, describeNoSuggestionsReason, userMessage } from '../domain/analysis/analysis'
import {
  buildPollFailedMessage,
  buildRetryFailedMessage,
  buildStartFailedMessage,
  EMPTY_DOCUMENT_MESSAGE,
  HUB_NOT_READY_MESSAGE,
  UNKNOWN_ERROR_TEXT
} from '@stylistic/design'
import { addressSuggestions } from '../domain/address/address'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import { describeApplyError } from '../domain/failure/failure'
import { resolveSubtype } from '../domain/subtype/subtype'
import type { Change, Target } from '../domain/target/target.types'
import { buildStylisticCommentContent } from '../domain/comment/comment'
import type { Meta } from '../../lib/revise/revise.types'
import type { AnalysisProfileId } from '../domain/hubWire/hubWire.types'
import { splitText } from '../domain/chunker/chunker'
import type { FlowState, Ports, Flow } from './flow.types'
import { snapshotOf, tagOf, proposalText, resolutionProposal, otherKnownProposals, markMatches, presentControlIds, restoredItems, hasOpenTracked } from './flow.helpers'
import { POLL_INTERVAL_MS, AUTHOR, TRACKED_MESSAGE } from './flow.constants'
import { CONFLICT_UPDATE_MESSAGE } from '../domain/updateMessages/updateMessages.constants'
import { readMarking, conflictOf as conflictOutcome, recoverEntry, runUpdate } from './flow.update'
import type { UpdateHost } from './flow.update.types'

/** Whether the pane may accept or reject this item itself. */
export function canResolve(state: FlowState, item: Item): boolean {
  return !state.tracked && item.status === 'marked'
}

/** The analysis flow: it checks the hub, reads the document, sends it, polls, places the suggestions and marks them. */
export function createFlow(ports: Ports): Flow {
  let state: FlowState = { phase: 'idle', items: [] }
  let analysisId: string | undefined
  let selection = false
  let profile: string | undefined
  let chunkErrors = 0
  let fresh = false
  /** The user cancelled while the changes were being marked: the ones already in the document stay. */
  let stopMarking = false
  let marking: { current: Suggestion; total: number } | undefined
  let ledger: LedgerEntry[] = []
  let ledgerBlocked = false
  const updates: { [id: string]: Promise<{ status: 'updated' } | { status: 'conflict'; text?: string } | { status: 'failed' }> } = {}
  /** What a retried query needs of the run it asks for: the text that was sent and where it sat. */
  let retained: { id: string; paragraphs: string[]; analysis: ReturnType<typeof buildAnalysisText>; offset: number; documentId: string } | undefined
  let reviewSequence = 0
  function nextReviewId(): string {
    reviewSequence++
    return 'review-' + reviewSequence
  }

  function publish(next: FlowState): void {
    state = next
    ports.onState(snapshotOf(state, { marking: marking, selection: selection, profile: profile, chunkErrors: chunkErrors, fresh: fresh }))
  }

  /** Writes the ledger back; the review is still usable when this fails, so it never rejects. */
  function persist(): Promise<void> {
    if (ledgerBlocked) return Promise.resolve()
    return ports.ledger.save(serializeLedger(ledger)).then(undefined, function () {
      // A ledger that cannot be written only costs the restore on reopening.
    })
  }

  /** Writes the ledger back for an update, where a failed save must abort or recover. */
  function persistStrict(): Promise<void> {
    if (ledgerBlocked) return Promise.reject(new Error('La memoria de revisión no se puede escribir.'))
    return ports.ledger.save(serializeLedger(ledger))
  }

  function find(suggestionId: string): Item | undefined {
    for (let i = 0; i < state.items.length; i++) {
      if ((state.items[i] as Item).suggestion.id === suggestionId) return state.items[i]
    }
    return undefined
  }

  const host: UpdateHost = {
    ports: ports,
    entries: function () { return ledger },
    setEntries: function (next) { ledger = next },
    find: find,
    state: function () { return state },
    setState: function (next) { state = next },
    publish: function () { publish(state) },
    persist: persistStrict
  }

  /** Polls until the analysis stops running. */
  function settle(snapshot: HubAnalysis): Promise<HubAnalysis> {
    if (snapshot.status !== 'running') return Promise.resolve(snapshot)
    publish({ phase: 'analyzing', items: [], progress: snapshot.progress || undefined })
    return ports
      .wait(POLL_INTERVAL_MS)
      .then(function () {
        return ports.hub.poll(snapshot.id)
      })
      .then(settle)
  }

  /** Records the finished analysis in the ledger: what the document will show again when it is reopened. */
  function remember(id: string, items: Item[], tracked: boolean): Promise<void> {
    ledger = recordAnalysis(ledger, {
      analysisId: id,
      isSelection: selection,
      recordedAt: ports.now().toISOString(),
      tracked: tracked,
      suggestions: items.map(function (item) {
        const entry: { suggestion: Suggestion; target?: Item['target']; failure?: { reason: string; message: string; stage?: 'context' | 'anchor' } } = { suggestion: item.suggestion }
        if (item.status === 'failed') {
          entry.failure = { reason: item.reason || 'command-error', message: item.message || '' }
          if (item.stage) entry.failure.stage = item.stage
        } else if (item.target) {
          entry.target = item.target
        }
        return entry
      })
    })
    return persist()
  }

  /** `offset` is the document index of the first paragraph that was analysed: placements count from it. */
  /** Tells the hub's diagnostics log about the suggestions that did not reach the document, if the user lets it. */
  function reportFailures(documentId: string, items: Item[], appliedBefore: { [id: string]: string[] }): void {
    if (!ports.settings().reportApplyFailures) return
    const context = ports.diagnostics()
    for (let i = 0; i < items.length; i++) {
      const item = items[i] as Item
      if (item.status !== 'failed') continue
      const body = buildApplyFailureBody(
        { suggestionId: item.suggestion.id, reason: item.reason || '', stage: item.stage, message: item.message || '', appliedBefore: appliedBefore[item.suggestion.id] },
        documentId,
        context
      )
      if (body) void ports.hub.reportApplyFailure(body)
    }
  }

  /** `offset` is the document index of the first paragraph that was analysed: placements count from it. */
  function mark(
    paragraphs: string[],
    analysis: ReturnType<typeof buildAnalysisText>,
    offset: number,
    documentId: string,
    result: HubAnalysis
  ): Promise<void> {
    const appliedBefore: { [id: string]: string[] } = {}
    const applied: string[] = []
    const suggestions: Suggestion[] = collectSuggestions(result.chunks)
    profile = result.profile
    chunkErrors = describeFailures(result.chunks).length
    fresh = true
    const items: Item[] = []
    const byId: { [id: string]: Item } = {}
    for (let i = 0; i < suggestions.length; i++) {
      const suggestion = suggestions[i] as Suggestion
      const item: Item = { suggestion: suggestion, status: 'pending', tag: tagOf(suggestion) }
      items.push(item)
      byId[suggestion.id] = item
    }
    const addressed = addressSuggestions(analysis, suggestions)
    for (let f = 0; f < addressed.failures.length; f++) {
      const failure = addressed.failures[f] as (typeof addressed.failures)[number]
      const item = byId[failure.suggestionId] as Item
      item.status = 'failed'
      item.reason = failure.reason
      item.message = failure.message
      if (failure.stage) item.stage = failure.stage
    }
    const work: { item: Item; paragraph: number; offset: number }[] = []
    for (let p = 0; p < addressed.placed.length; p++) {
      const placement = addressed.placed[p] as (typeof addressed.placed)[number]
      const item = byId[placement.suggestionId] as Item
      item.target = {
        paragraph: placement.paragraph + offset,
        text: placement.targetText,
        occurrence: placement.occurrence,
        occurrences: placement.occurrences
      }
      work.push({ item: item, paragraph: placement.paragraph + offset, offset: placement.offset })
    }
    work.sort(function (a, b) {
      return a.paragraph !== b.paragraph ? a.paragraph - b.paragraph : b.offset - a.offset
    })
    marking = undefined
    state = { phase: 'marking', items: items }
    publish(state)
    if (work.length === 0) {
      publish({ phase: 'done', items: items, reviewId: nextReviewId() })
      reportFailures(documentId, items, appliedBefore)
      return remember(result.id, items, false)
    }

    return ports.isTrackingOn().then(function (tracked) {
      state.tracked = tracked
      publish(state)
      return ports.readDocument().then(function (now) {
        let chain: Promise<void> = Promise.resolve()
        work.forEach(function (entry) {
          chain = chain.then(function () {
            if (stopMarking) return
            const item = entry.item
            marking = { current: item.suggestion, total: work.length }
            publish(state)
            const current = now[entry.paragraph]
            if (!current || current.text !== paragraphs[entry.paragraph]) {
              item.status = 'failed'
              item.reason = 'paragraph-changed'
              item.message = PARAGRAPH_CHANGED_MESSAGE
              appliedBefore[item.suggestion.id] = applied.slice()
              publish(state)
              return
            }
            const subtype = resolveSubtype(item.suggestion)
            const change: Change = {
              kind: subtype.kind,
              tag: item.tag
            }
            if (ports.settings().insertWordComments) change.comment = buildStylisticCommentContent(item.suggestion.category, item.suggestion.justification)
            if (subtype.kind === 'replace') change.text = subtype.text
            const meta: Meta = { author: AUTHOR, date: ports.now().toISOString() }
            return ports.apply(item.target as Target, change, meta, tracked).then(
              function () {
                item.status = 'marked'
                applied.push(item.suggestion.id)
                publish(state)
              },
              function (error: Error) {
                item.status = 'failed'
                const described = describeApplyError(error)
                item.reason = described.reason
                item.message = described.message
                appliedBefore[item.suggestion.id] = applied.slice()
                publish(state)
              }
            )
          })
        })
        return chain.then(function () {
          if (stopMarking) {
            for (let i = items.length - 1; i >= 0; i--) if ((items[i] as Item).status === 'pending') items.splice(i, 1)
            state.items = items
          }
          state.phase = 'done'
          state.reviewId = nextReviewId()
          publish(state)
          reportFailures(documentId, items, appliedBefore)
          return remember(result.id, items, !!state.tracked)
        })
      })
    })
  }

  /** Polls the run to its end, then marks it. A failing poll keeps the run so its query can be retried. */
  function conclude(kept: NonNullable<typeof retained>, snapshot: HubAnalysis, failedMessage: (detail: string) => string): Promise<void> {
    return settle(snapshot).then(
      function (result) {
        if (result.status === 'canceled') {
          publish({ phase: 'idle', items: [] })
          return
        }
        // As the main add-in does: an analysis that gave suggestions is marked even when a chunk failed;
        // one that gave none says why (the chunks' causes) or that nothing was found.
        if (collectSuggestions(result.chunks).length === 0 && describeFailures(result.chunks).length > 0) {
          publish({ phase: 'error', message: describeNoSuggestionsReason(describeFailures(result.chunks)), items: [] })
          return
        }
        return mark(kept.paragraphs, kept.analysis, kept.offset, kept.documentId, result)
      },
      function (error: unknown) {
        publish({ phase: 'error', message: failedMessage(userMessage(error)), retry: 'query', items: [] })
      }
    )
  }

  function run(genre: AnalysisProfileId): Promise<void> {
    return ports.readDocument().then(function (source) {
      return ports.readSelection().then(function (scope) {
        return analyse(genre, source, scope)
      })
    })
  }

  /** Sends the analysed text (the whole body or the selection's paragraphs) and follows the run to its end. */
  function analyse(
    genre: AnalysisProfileId,
    source: { text: string; indented: boolean }[],
    scope: { first: number; count: number } | undefined
  ): Promise<void> {
    selection = !!scope
    const offset = scope ? scope.first : 0
    const analysis = buildAnalysisText(scope ? source.slice(scope.first, scope.first + scope.count) : source)
    const chunks = splitText(analysis.text)
    if (chunks.length === 0) {
      publish({ phase: 'error', message: EMPTY_DOCUMENT_MESSAGE, items: [] })
      return Promise.resolve()
    }
    const paragraphs: string[] = []
    for (let i = 0; i < source.length; i++) paragraphs.push((source[i] as { text: string }).text)
    return ports.documentId().then(function (documentId) {
      const body: { genre: AnalysisProfileId; title?: string; chunks: { id: string; text: string }[] } = { genre: genre, chunks: chunks }
      const title = ports.documentTitle()
      if (title !== undefined) body.title = title
      publish({ phase: 'analyzing', items: [] })
      return ports.hub
        .start(documentId, body)
        .then(undefined, function (error: unknown) {
          throw new Error(buildStartFailedMessage(userMessage(error).replace(/^\s+|\s+$/g, '') || UNKNOWN_ERROR_TEXT))
        })
        .then(function (started) {
          analysisId = started.id
          retained = { id: started.id, paragraphs: paragraphs, analysis: analysis, offset: offset, documentId: documentId }
          return conclude(retained, started, buildPollFailedMessage)
        })
    })
  }

  return {
    analyze: function (genre) {
      analysisId = undefined
      retained = undefined
      selection = false
      stopMarking = false
      publish({ phase: 'checking', items: [] })
      return ports.hub
        .status()
        .then(function (status) {
          if (!status.ready) {
            publish({ phase: 'not-ready', message: status.reason || HUB_NOT_READY_MESSAGE, items: [] })
            return
          }
          return run(genre)
        })
        .then(undefined, function (error: unknown) {
          publish({ phase: 'error', message: userMessage(error) || 'Error desconocido', items: [] })
        })
    },
    restore: function () {
      return ports.ledger.load().then(function (text) {
        const loaded = parseLedger(text)
        // A ledger of another version or one that cannot be read is never overwritten: the review starts empty.
        if (loaded.status === 'unsupported' || loaded.status === 'unreadable') ledgerBlocked = true
        if (loaded.status !== 'loaded') return false
        ledger = loaded.snapshot.entries
        const notices: { [id: string]: string } = {}
        let recovered = false
        let chain: Promise<void> = Promise.resolve()
        for (let i = 0; i < ledger.length; i++) {
          const entry = ledger[i] as LedgerEntry
          if (!entry.update) continue
          const id = entry.suggestion.id
          chain = chain.then(function () {
            return recoverEntry(host, id).then(function (action) {
              if (action === 'none') return
              recovered = true
              if (action === 'conflict') notices[id] = CONFLICT_UPDATE_MESSAGE
            })
          })
        }
        return chain.then(function () {
          return ports.ledger.tags().then(function (tags) {
            const settled = reconcile(ledger, presentControlIds(tags))
            ledger = settled.entries
            if (ledger.length === 0) return false
            if (settled.changed || recovered) void persist()
            selection = (ledger[ledger.length - 1] as LedgerEntry).isSelection
            profile = undefined
            chunkErrors = 0
            fresh = false
            publish({ phase: 'done', items: restoredItems(ledger, notices), tracked: hasOpenTracked(ledger), reviewId: nextReviewId() })
            return true
          })
        })
      }, function () {
        return false
      })
    },
    clearLedger: function () {
      ledger = []
      selection = false
      fresh = false
      publish({ phase: 'idle', items: [] })
      return persist()
    },
    discardFailed: function (ids) {
      const result = discard(ledger, ids)
      ledger = result.entries
      const dropped: DiscardedEntry[] = result.discarded
      const gone: { [id: string]: boolean } = {}
      for (let i = 0; i < dropped.length; i++) gone[(dropped[i] as DiscardedEntry).entry.suggestion.id] = true
      const before = state.items.slice()
      publish({ ...state, items: state.items.filter(function (item) { return !gone[item.suggestion.id] }) })
      void persist()
      return function () {
        ledger = reinstate(ledger, dropped)
        const now: { [id: string]: boolean } = {}
        for (let i = 0; i < state.items.length; i++) now[(state.items[i] as Item).suggestion.id] = true
        publish({ ...state, items: before.filter(function (item) { return gone[item.suggestion.id] || now[item.suggestion.id] }) })
        void persist()
      }
    },
    retryQuery: function () {
      const kept = retained
      if (!kept) return Promise.resolve()
      publish({ phase: 'analyzing', items: [] })
      return ports.hub
        .poll(kept.id)
        .then(function (snapshot) {
          return conclude(kept, snapshot, buildRetryFailedMessage)
        }, function (error: unknown) {
          publish({ phase: 'error', message: buildRetryFailedMessage(userMessage(error)), retry: 'query', items: [] })
        })
        .then(undefined, function (error: unknown) {
          publish({ phase: 'error', message: userMessage(error) || 'Error desconocido', items: [] })
        })
    },
    cancel: function () {
      if (state.phase === 'marking') {
        stopMarking = true
        return Promise.resolve()
      }
      if (!analysisId) return Promise.resolve()
      return ports.hub.cancel(analysisId)
    },
    resolve: function (suggestionId, action, comment) {
      if (state.tracked) return Promise.reject(new Error(TRACKED_MESSAGE))
      const foundItem = find(suggestionId)
      if (!foundItem || !canResolve(state, foundItem)) return Promise.reject(new Error('Este cambio ya no se puede aceptar ni rechazar desde el panel.'))
      const item = foundItem
      const entry = ledger.filter(function (candidate) { return candidate.suggestion.id === suggestionId })[0]
      const current = proposalText(item.suggestion)
      const reported = resolutionProposal(entry, item.suggestion)
      function proceed(): Promise<void> {
        ledger = recordResolutionRequest(ledger, suggestionId, action)
        return persist().then(function () {
          return ports.resolveChange(item.tag, action)
        }).then(function () {
          item.status = action === 'accept' ? 'accepted' : 'rejected'
          publish(state)
          ledger = recordResolution(ledger, suggestionId, action, action === 'accept' ? 'accepted' : 'rejected')
          void persist()
          const sent = reported ? ports.hub.feedback(suggestionId, action, comment, reported) : ports.hub.feedback(suggestionId, action, comment)
          return sent.then(undefined, function () {
            // Feedback never undoes a resolved change.
          })
        })
      }
      if (!entry || (entry.initialText === undefined && entry.update === undefined)) return proceed()
      return readMarking(host, item).then(function (reading) {
        const expectedOriginal = item.target && item.target.text !== undefined ? item.target.text : undefined
        if (markMatches(reading, item.suggestion, current, expectedOriginal)) return proceed()
        conflictOutcome(host, item, reading, otherKnownProposals(entry, current))
        return Promise.reject(new Error(CONFLICT_UPDATE_MESSAGE))
      }, function () {
        return Promise.reject(new Error(CONFLICT_UPDATE_MESSAGE))
      })
    },
    updateSuggestion: function (suggestionId, text, origin) {
      const flying = updates[suggestionId]
      if (flying) return flying
      const run = runUpdate(host, suggestionId, text, origin)
      updates[suggestionId] = run
      return run.then(function (outcome) {
        delete updates[suggestionId]
        return outcome
      }, function (error) {
        delete updates[suggestionId]
        throw error
      })
    },
    reveal: function (suggestionId) {
      const item = find(suggestionId)
      if (!item || !item.target) return Promise.resolve()
      // With Track Changes on there is no tagged control, and Word's search skips the text it now shows as
      // deleted: a replacement is found by its new text (its first hit in the paragraph).
      const subtype = resolveSubtype(item.suggestion)
      if (state.tracked && item.status === 'marked' && subtype.kind === 'replace' && subtype.text) {
        return ports.reveal(item.tag, { paragraph: item.target.paragraph, text: subtype.text, occurrence: 0 })
      }
      return ports.reveal(item.tag, item.target)
    }
  }
}