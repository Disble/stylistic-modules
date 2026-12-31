import { REVIEW_CLOSED_MESSAGE, buildDiscardToastMessage } from '@stylistic/design'
import { acceptCard, discardCards, keptOutside, markConsulted, rejectCard, restoreCards, restoreReview, updateProposal } from '../review/review'
import type { AnalysisResult } from '../analysis/analysis.types'
import type { Card, RemovedCard, Review, Selection } from '../review/review.types'
import { isAccepted, markedText, placeSuggestions, proposalOf, settleMark } from './session.helpers'
import { NO_NOTE_MESSAGE, SELECTION_PREVIEW_LENGTH, UNDO_DURATION_MS } from './session.constants'
import type { NoteHandle, PendingQuery, SelectionPreview, Session, SessionPorts, SessionState } from './session.types'

/** Ties the review of the open note to its editor: analyse, restore, accept, reject. */
export function createSession(ports: SessionPorts): Session {
  let state: Omit<SessionState, 'tokenMissing' | 'selection' | 'undo'> = { busy: false }
  const listeners = new Set<() => void>()
  /** The analysis the hub holds that could not be read, and the scope it was started for. */
  let pending: PendingQuery | undefined
  /** Whether the author cancelled the analysis in progress. */
  let cancelRequested = false
  /** The cards the last discard took out, while the author can bring them back. */
  let undoable: { path: string; removed: RemovedCard[]; cancel: () => void } | undefined

  function set(next: Partial<typeof state>): void {
    state = { ...state, ...next }
    listeners.forEach((listener) => listener())
  }

  /** The undo on offer for the note shown, if any. */
  function undoNotice(): SessionState['undo'] {
    return undoable && undoable.path === state.path ? { message: buildDiscardToastMessage(undoable.removed.length) } : undefined
  }

  function clearUndo(): void {
    undoable?.cancel()
    undoable = undefined
  }

  async function discardCardsOf(ids: ReadonlyArray<string>): Promise<void> {
    if (!state.review || !state.path) return
    const { review, removed } = discardCards(state.review, ids)
    if (removed.length === 0) return
    clearUndo()
    const path = state.path
    undoable = { path, removed, cancel: ports.later(() => ((undoable = undefined), set({})), UNDO_DURATION_MS) }
    await keep(path, review)
  }

  async function keep(path: string, review: Review): Promise<void> {
    set({ path, review })
    await ports.store.saveReview(path, review)
  }

  /**
   * The review to show for the note. The one in memory is the newest while the note is the one shown; the file only
   * knows what was saved before, and a review closed or without cards leaves nothing to show.
   */
  async function reviewOf(note: NoteHandle): Promise<Review | undefined> {
    const inMemory = state.path === note.path ? state.review : undefined
    if (inMemory) return inMemory
    const stored = await ports.store.loadReview(note.path)
    return stored?.cards.length ? stored : undefined
  }

  /** The editor of the note the pane shows, when it is still the one in front. */
  function shown(): NoteHandle | undefined {
    const note = ports.note()
    return note && note.path === state.path ? note : undefined
  }

  /** Analyses the open note, or reads again the analysis the hub still holds when `resume` is given. */
  async function analyseOpenNote(resume: PendingQuery | undefined): Promise<void> {
    const note = ports.note()
    if (!note) return set({ message: NO_NOTE_MESSAGE })
    clearUndo()
    pending = undefined
    cancelRequested = false
    set({ busy: true, message: undefined, failure: undefined })
    try {
      await analyseAndPlace(note, resume)
    } finally {
      set({ busy: false })
    }
  }

  async function analyseAndPlace(note: NoteHandle, resume: PendingQuery | undefined): Promise<void> {
    const earlier = await ports.store.loadReview(note.path)
    const documentId = resume?.documentId ?? earlier?.documentId ?? ports.newId()
    const selection = resume ? resume.selection : note.selection()
    const result = await request(note, documentId, selection, resume)
    if (!result.ok) return failed(result, { documentId, selection })
    const kept = selection ? keptOutside(earlier, (id) => note.markRange(id), selection) : []
    const { review, marks } = placeSuggestions(documentId, result.suggestions, note, selection, kept)
    note.setMarks(marks)
    await keep(note.path, review)
    ports.reportFailures(documentId, review.cards)
    set({ message: result.notice })
  }

  /** Asks the hub for the analysis: a new one of the text, or the one it already holds. */
  function request(note: NoteHandle, documentId: string, selection: Selection | undefined, resume: PendingQuery | undefined): Promise<AnalysisResult> {
    const cancelled = (): boolean => cancelRequested
    if (resume) return ports.resume(resume.analysisId, cancelled)
    return ports.analyse({ documentId, genre: ports.profile(), text: selection?.text ?? note.text(), title: note.title }, cancelled)
  }

  /** Shows why the analysis failed: with a way to try again when there is one, else as a plain message. */
  function failed(result: Extract<AnalysisResult, { ok: false }>, scope: Omit<PendingQuery, 'analysisId'>): void {
    if (result.retry?.kind === 'query') pending = { ...scope, analysisId: result.retry.analysisId }
    set(result.retry ? { failure: { message: result.message, retry: result.retry.kind } } : { message: result.message })
  }


  /** Sends feedback with the proposal and consulted data only when the card carries them. */
  function sendFeedback(
    action: 'accept' | 'reject',
    id: string,
    comment: string | undefined,
    proposal: { text: string; origin: 'alternative' | 'author' } | undefined,
    card: Card | undefined
  ): void {
    const consulted = card?.consulted === true ? true : undefined
    if (proposal && consulted) ports.feedback(id, action, comment, proposal, true)
    else if (proposal) ports.feedback(id, action, comment, proposal)
    else if (consulted) ports.feedback(id, action, comment, undefined, true)
    else ports.feedback(id, action, comment)
  }
  /** What the author has selected in the open note, if anything. */
  function selected(): SelectionPreview | undefined {
    const selection = ports.note()?.selection()
    return selection ? { chars: selection.text.length, preview: selection.text.slice(0, SELECTION_PREVIEW_LENGTH) } : undefined
  }

  return {
    state: () => ({ ...state, selection: selected(), tokenMissing: !ports.hasToken(), undo: undoNotice() }),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    analyse: () => analyseOpenNote(undefined),
    cancel() {
      if (state.busy) cancelRequested = true
    },
    async retry() {
      if (state.failure?.retry === 'analysis') return analyseOpenNote(undefined)
      if (pending) return analyseOpenNote(pending)
    },
    async restore() {
      const note = ports.note()
      if (!note) return set({ path: undefined, review: undefined })
      if (state.busy) return
      if (state.path !== note.path) {
        pending = undefined
        state = { ...state, failure: undefined }
      }
      const saved = await reviewOf(note)
      if (!saved) {
        note.setMarks([])
        return set({ path: note.path, review: undefined, message: undefined })
      }
      const { review, marks } = restoreReview(saved, note.text())
      note.setMarks(marks)
      await keep(note.path, review)
      set({ message: undefined })
    },
    async update(id, _from, to, origin) {
      const review = state.review
      const path = state.path
      if (!review || !path) return { status: 'failed' }
      const card = review.cards.find((candidate) => candidate.id === id && candidate.status === 'pending')
      if (!card || card.type !== 'track-change') return { status: 'failed' }
      const changed = updateProposal(review, id, to, origin)
      try {
        await ports.store.saveReview(path, changed)
      } catch {
        return { status: 'failed' }
      }
      set({ path, review: changed })
      return { status: 'updated' }
    },
    async markConsulted(id) {
      const review = state.review
      const path = state.path
      if (!review || !path) return
      const changed = markConsulted(review, id)
      if (changed === review || changed.cards.every((card, index) => card === review.cards[index])) return
      set({ path, review: changed })
      await ports.store.saveReview(path, changed)
    },
    async accept(id, comment) {
      if (!state.review || !state.path) return
      const card = state.review.cards.find((candidate) => candidate.id === id && candidate.status === 'pending')
      const note = shown()
      const marked = markedText(note, id)
      const proposal = proposalOf(card)
      const { review, replacement } = acceptCard(state.review, id, marked?.text)
      settleMark(note, marked, id, replacement)
      await keep(state.path, review)
      if (card && isAccepted(review, id)) {
        sendFeedback('accept', id, comment, proposal, card)
      }
    },
    async reject(id, comment) {
      if (!state.review || !state.path) return
      const card = state.review.cards.find((candidate) => candidate.id === id && candidate.status === 'pending')
      const proposal = proposalOf(card)
      shown()?.removeMark(id)
      await keep(state.path, rejectCard(state.review, id))
      if (card) {
        sendFeedback('reject', id, comment, proposal, card)
      }
    },
    discard: discardCardsOf,
    async undoDiscard() {
      if (!undoable || !state.review || state.path !== undoable.path) return
      const { removed } = undoable
      clearUndo()
      await keep(state.path, restoreCards(state.review, removed))
    },
    async renamed(from, to) {
      const moved = ports.store.moveReview(from, to)
      if (state.path === from) set({ path: to })
      if (undoable?.path === from) undoable.path = to
      await moved
    },
    async closeReview() {
      if (!state.review || !state.path) return
      const { path } = state
      const { documentId } = state.review
      clearUndo()
      shown()?.setMarks([])
      set({ review: undefined, message: REVIEW_CLOSED_MESSAGE })
      await ports.store.saveReview(path, { documentId, cards: [] })
    },
    tokenChanged() {
      set({})
    },
    selectionChanged() {
      set({})
    },
    reveal(id) {
      shown()?.reveal(id)
    },
    inquiryDocument(id) {
      const note = shown()
      if (!note) return undefined
      try {
        const text = note.text()
        const range = note.markRange(id)
        return range ? { text, range } : { text }
      } catch {
        return undefined
      }
    }
  }
}
