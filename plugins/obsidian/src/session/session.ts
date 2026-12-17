import { acceptCard, discardCard, rejectCard, restoreReview, startReview } from '../review/review'
import type { Review } from '../review/review.types'
import { NO_NOTE_MESSAGE } from './session.constants'
import type { NoteHandle, Session, SessionPorts, SessionState } from './session.types'

/** Ties the review of the open note to its editor: analyse, restore, accept, reject. */
export function createSession(ports: SessionPorts): Session {
  let state: Omit<SessionState, 'tokenMissing'> = { busy: false }
  const listeners = new Set<() => void>()

  function set(next: Partial<typeof state>): void {
    state = { ...state, ...next }
    listeners.forEach((listener) => listener())
  }

  async function keep(path: string, review: Review): Promise<void> {
    set({ path, review })
    await ports.store.saveReview(path, review)
  }

  /** The editor of the note the pane shows, when it is still the one in front. */
  function shown(): NoteHandle | undefined {
    const note = ports.note()
    return note && note.path === state.path ? note : undefined
  }

  return {
    state: () => ({ ...state, tokenMissing: !ports.hasToken() }),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async analyse() {
      const note = ports.note()
      if (!note) return set({ message: NO_NOTE_MESSAGE })
      set({ busy: true, message: undefined })
      try {
        const documentId = (await ports.store.loadReview(note.path))?.documentId ?? ports.newId()
        const result = await ports.analyse({ documentId, genre: ports.profile(), text: note.text() })
        if (!result.ok) return set({ message: result.message })
        const { review, marks } = startReview(documentId, result.suggestions, note.text())
        note.setMarks(marks)
        await keep(note.path, review)
        set({ message: result.notice })
      } finally {
        set({ busy: false })
      }
    },
    async restore() {
      const note = ports.note()
      if (!note) return set({ path: undefined, review: undefined })
      if (state.busy) return
      // The review in memory is the newest while the note is the one shown; the file only knows what was saved before.
      const saved = state.path === note.path && state.review ? state.review : await ports.store.loadReview(note.path)
      if (!saved) {
        note.setMarks([])
        return set({ path: note.path, review: undefined, message: undefined })
      }
      const { review, marks } = restoreReview(saved, note.text())
      note.setMarks(marks)
      await keep(note.path, review)
      set({ message: undefined })
    },
    async accept(id) {
      if (!state.review || !state.path) return
      const note = shown()
      const range = note?.markRange(id)
      const rangeText = note && range ? note.text().slice(range.from, range.to) : undefined
      const { review, replacement } = acceptCard(state.review, id, rangeText)
      if (note && range && replacement !== undefined) note.replace(range.from, range.to, replacement)
      note?.removeMark(id)
      await keep(state.path, review)
    },
    async reject(id) {
      if (!state.review || !state.path) return
      shown()?.removeMark(id)
      await keep(state.path, rejectCard(state.review, id))
    },
    async discard(id) {
      if (!state.review || !state.path) return
      await keep(state.path, discardCard(state.review, id))
    },
    tokenChanged() {
      set({})
    },
    reveal(id) {
      shown()?.reveal(id)
    }
  }
}
