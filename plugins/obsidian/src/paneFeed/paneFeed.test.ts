import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANALYSIS_CANCELLED_MESSAGE, REVIEW_CLOSED_MESSAGE } from '@stylistic/design'
import {
  clearTaskpaneAsyncAnalysisSession,
  editResultsPanelInquiry,
  getResultsPanelState,
  getTaskpaneShellState,
  openResultsPanelInquiry,
  resetResultsPanelState,
  resetTaskpaneShellState,
  sendResultsPanelInquiry,
  setSelectionPreviewSnapshot,
  showResultsPanelStrip,
  showResultsPanelToast,
  useSelectionPreviewStore
} from '@stylistic/ui'
import type { ResultsPanelDeps } from '@stylistic/ui'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
import type { Card, Review } from '../review/review.types'
import type { Session, SessionState } from '../session/session.types'
import { createPaneFeed } from './paneFeed'

/** A pending card of an invented note. */
function card(id: string, status: Card['status'] = 'pending'): Card {
  return { id, category: 'gramatica', type: 'track-change', context: 'Ellas llego tarde.', anchor: 'llego', proposed: 'llegaron', justification: 'El sujeto es plural.', severity: 'high', status }
}

/** A session whose state the test sets; `emit` tells the listeners. */
function fakeSession(first: Partial<SessionState> = {}) {
  let current: SessionState = { busy: false, tokenMissing: false, ...first }
  const listeners = new Set<() => void>()
  const session = { state: () => current, subscribe: (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)) } as unknown as Session
  return {
    session,
    /** Changes the state, tells the listeners and lets the feed catch up. */
    emit: async (next: Partial<SessionState>) => {
      current = { ...current, ...next }
      listeners.forEach((listener) => listener())
      await Promise.resolve()
    }
  }
}

/** The results panel's dependencies; these tests never call them. */
const deps = {} as ResultsPanelDeps
/** A review of the given cards. */
const review = (...cards: Card[]): Review => ({ documentId: 'doc', cards })

/** Starts a feed over a fake session, with a note titled "Capítulo 3". */
function start(first: Partial<SessionState> = {}) {
  const fake = fakeSession(first)
  const feed = createPaneFeed({ session: fake.session, deps, noteTitle: () => 'Capítulo 3' })
  const stop = feed.start()
  return { ...fake, feed, stop }
}

beforeEach(() => {
  vi.useFakeTimers()
  resetTaskpaneShellState()
  resetResultsPanelState()
  clearTaskpaneAsyncAnalysisSession()
  setSelectionPreviewSnapshot({ hasSelection: false, charCount: 0, preview: '' })
})
afterEach(() => vi.useRealTimers())

describe('the review', () => {
  it('shows the cards of the saved review as soon as the feed starts, without the restoring screen', async () => {
    start({ path: 'a.md', review: review(card('a'), card('b')) })
    expect(getResultsPanelState().visible).toBe(true)
    expect(getResultsPanelState().cards.map((entry) => entry.suggestion.id)).toEqual(['a', 'b'])
    expect(getTaskpaneShellState().isRestoringReview).toBe(false)
  })

  it('shows nothing when the note has no review, and clears the cards when the review goes', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    await emit({ review: undefined })
    expect(getResultsPanelState().visible).toBe(false)
    expect(getResultsPanelState().cards).toEqual([])
  })

  it('replaces the cards when the review changes under the pane, as when another note is shown', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    await emit({ path: 'b.md', review: review(card('x'), card('y', 'accepted')) })
    expect(getResultsPanelState().cards.map((entry) => [entry.suggestion.id, entry.state])).toEqual([['x', 'pending'], ['y', 'accepted']])
  })

  it('leaves the panel alone when it already shows what the review says, so a toast and a typed comment survive', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    showResultsPanelToast('Descartada')
    await emit({ message: undefined, selection: { chars: 3, preview: 'abc' } })
    expect(getResultsPanelState().toast?.message).toBe('Descartada')
  })
})

describe('the analysis', () => {
  it('shows the waiting screen with the note title while the analysis runs, and hides the cards', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    await emit({ busy: true, selection: { chars: 5, preview: 'hola' } })
    const shell = getTaskpaneShellState()
    expect(shell.isAnalyzeLoading).toBe(true)
    expect(shell.progress.visible).toBe(true)
    expect(shell.progress.asyncSession.isSelection).toBe(true)
    expect(shell.waiting.documentTitle).toBe('Capítulo 3')
    expect(getResultsPanelState().visible).toBe(false)
  })

  it('lets the author cancel once the hub has named the analysis, and shows what the hub reports', async () => {
    const { emit, feed } = start({ path: 'a.md' })
    await emit({ busy: true })
    expect(getTaskpaneShellState().progress.asyncSession.activeAnalysisId).toBeNull()
    feed.analysisProgress({ analysisId: 'an-1', progress: { pass: 'correction', section: 'writing' }, profile: 'pending' })
    const shell = getTaskpaneShellState()
    expect(shell.progress.asyncSession).toMatchObject({ phase: 'polling', activeAnalysisId: 'an-1' })
    expect(shell.waiting.analysis).toEqual({ progress: { pass: 'correction', section: 'writing' }, profile: 'pending' })
  })

  it('ignores a pass it does not know and a report that arrives with no analysis running', async () => {
    const { emit, feed } = start({ path: 'a.md' })
    feed.analysisProgress({ analysisId: 'an-0', progress: { pass: 'correction', section: 'writing' }, profile: 'pending' })
    expect(getTaskpaneShellState().progress.asyncSession.activeAnalysisId).toBeNull()
    await emit({ busy: true })
    feed.analysisProgress({ analysisId: 'an-1', progress: { pass: 'pasada-nueva', section: 'writing' }, profile: 'updated' })
    expect(getTaskpaneShellState().waiting.analysis?.progress).toBeNull()
  })

  it('shows the results with the summary strip when the analysis ends with placed suggestions', async () => {
    const { emit } = start({ path: 'a.md' })
    await emit({ busy: true })
    await emit({ busy: false, review: review(card('a'), card('b'), card('c', 'not-applied')) })
    const shell = getTaskpaneShellState()
    expect(shell.isAnalyzeLoading).toBe(false)
    expect(shell.progress.visible).toBe(false)
    expect(getResultsPanelState().visible).toBe(true)
    expect(getResultsPanelState().cards).toHaveLength(3)
    expect(getResultsPanelState().strip?.markedCount).toBe(2)
  })

  it('shows no strip when the saved review is shown again without an analysis', async () => {
    start({ path: 'a.md', review: review(card('a')) })
    expect(getResultsPanelState().strip).toBeUndefined()
  })

  it('brings the earlier cards back when the analysis ends without replacing them', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    await emit({ busy: true })
    await emit({ message: ANALYSIS_CANCELLED_MESSAGE })
    await emit({ busy: false })
    expect(getResultsPanelState().visible).toBe(true)
    expect(getResultsPanelState().strip).toBeUndefined()
  })

  it('shows the error screen with the retry that fits, and takes it away when the failure goes', async () => {
    const { emit } = start({ path: 'a.md' })
    await emit({ busy: true })
    await emit({ busy: false, failure: { message: 'No se pudo leer.', retry: 'query' } })
    expect(getTaskpaneShellState().analysisError).toEqual({ message: 'No se pudo leer.', retryKind: 'retry-query', visible: true })
    await emit({ busy: true, failure: undefined })
    expect(getTaskpaneShellState().analysisError.visible).toBe(false)
    await emit({ busy: false, failure: { message: 'Falló.', retry: 'analysis' } })
    expect(getTaskpaneShellState().analysisError).toMatchObject({ retryKind: 'full-retry', visible: true })
  })

  it('keeps the earlier cards hidden behind the error screen of a query retry', async () => {
    const { emit } = start({ path: 'a.md', review: review(card('a')) })
    await emit({ busy: true })
    await emit({ busy: false, failure: { message: 'No se pudo leer.', retry: 'query' } })
    expect(getResultsPanelState().visible).toBe(false)
  })
})

describe('the messages', () => {
  it('says what the session says in the status bar, once, as a success when the author cancelled', async () => {
    const { emit } = start({ path: 'a.md' })
    await emit({ message: 'Abre una nota para revisarla.' })
    expect(getTaskpaneShellState().status).toEqual({ message: 'Abre una nota para revisarla.', type: 'error', visible: true })
    await emit({ message: undefined })
    await emit({ message: ANALYSIS_CANCELLED_MESSAGE })
    expect(getTaskpaneShellState().status).toMatchObject({ message: ANALYSIS_CANCELLED_MESSAGE, type: 'success' })
  })

  it('leaves the closed-review message to the home screen', async () => {
    const { emit } = start({ path: 'a.md' })
    await emit({ message: REVIEW_CLOSED_MESSAGE })
    expect(getTaskpaneShellState().status.visible).toBe(false)
  })

  it('says the token is missing when the pane opens without one, and when it goes missing', async () => {
    const { emit } = start({ tokenMissing: true })
    expect(getTaskpaneShellState().status).toMatchObject({ message: MISSING_TOKEN_MESSAGE, type: 'error', visible: true })
    vi.advanceTimersByTime(5000)
    await emit({ tokenMissing: false })
    expect(getTaskpaneShellState().status.visible).toBe(false)
    await emit({ tokenMissing: true })
    expect(getTaskpaneShellState().status.visible).toBe(true)
  })
})

describe('the selection', () => {
  it('shows the selected text and drops it when the selection goes', async () => {
    const { emit } = start({ path: 'a.md', selection: { chars: 412, preview: 'El farolero' } })
    expect(useSelectionPreviewStore.getState()).toMatchObject({ hasSelection: true, charCount: 412, preview: 'El farolero' })
    await emit({ selection: undefined })
    expect(useSelectionPreviewStore.getState()).toMatchObject({ hasSelection: false, charCount: 0 })
  })
})

describe('stop', () => {
  it('stops following the session', async () => {
    const { emit, stop } = start({ path: 'a.md' })
    stop()
    await emit({ selection: { chars: 1, preview: 'a' } })
    expect(useSelectionPreviewStore.getState().hasSelection).toBe(false)
  })

  it('stops the inquiry polling and leaves no timer when the pane is torn down', async () => {
    const progress = vi.fn(() => Promise.resolve([]))
    const pending = new Promise<never>(() => undefined)
    const inquiryDeps = {
      inquiries: {
        canInquire: async () => true,
        inquiryAvailability: async () => ({ available: true, progress: true }),
        inquiryProgress: progress,
        inquire: vi.fn(() => pending)
      }
    } as unknown as ResultsPanelDeps
    const fake = fakeSession({ path: 'a.md', review: review(card('a')) })
    const feed = createPaneFeed({ session: fake.session, deps: inquiryDeps, noteTitle: () => 'Capítulo 3' })
    const stop = feed.start()
    expect(await panelReady()).toBe(true)
    openResultsPanelInquiry('a')
    editResultsPanelInquiry('¿Por qué?')
    sendResultsPanelInquiry()
    await vi.advanceTimersByTimeAsync(500)
    expect(progress).toHaveBeenCalledTimes(1)
    showResultsPanelToast('Descartada')
    showResultsPanelStrip(1, undefined)

    stop()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(2000)
    expect(progress).toHaveBeenCalledTimes(1)
  })
})

/** Waits until the feed's access check offered questions. */
async function panelReady(): Promise<boolean> {
  await vi.advanceTimersByTimeAsync(0)
  return getResultsPanelState().canInquire
}
