import { describe, expect, it, vi } from 'vitest'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { REVIEW_CLOSED_MESSAGE } from '@stylistic/design'
import { createSession } from './session'
import type { NoteHandle, SessionPorts } from './session.types'
import type { Mark, Review } from '../review/review.types'

/** A track-change suggestion with the given id, context, anchor and replacement. */
function change(id: string, context: string, anchor: string, suggestedText: string): HubSuggestion {
  return { id, context, anchor, suggestedText, justification: 'Mejora el estilo.', category: 'estilo', severity: 'low', type: 'track-change' }
}

/** A suggestion that cannot be located in a note that does not hold it. */
const MISSING = change('c', 'El tren salió puntual', 'puntual', 'a tiempo')

/** A note of two paragraphs. */
const NOTE_TEXT = 'El viaje fue largo y cansado.\n\nLlegamos tarde a la estación.\n'

/** An editor of a note: its text, the marks it holds and the selection, if any; what the session does to it is recorded. */
function fakeNote(text: string, selection?: { from: number; to: number }) {
  const marks: Mark[] = []
  const handle: NoteHandle = {
    path: 'a.md',
    title: 'a',
    text: () => text,
    selection: () => (selection ? { ...selection, text: text.slice(selection.from, selection.to) } : undefined),
    replace() {},
    markRange: (id) => marks.find((mark) => mark.id === id),
    setMarks: (next) => void marks.splice(0, marks.length, ...next),
    removeMark: (id) => void marks.splice(0, marks.length, ...marks.filter((mark) => mark.id !== id)),
    reveal() {}
  }
  return { handle, marks }
}

/** Session ports with an in-memory store, the given note, the given hub answer and a token that can be present or not. */
function portsWith(saved: { review?: Review }, token: { present: boolean }, over: Partial<SessionPorts> = {}): SessionPorts {
  return {
    note: () => fakeNote('Otro texto.').handle,
    store: { loadReview: async () => saved.review, saveReview: async (_path, review) => void (saved.review = review), moveReview: async () => undefined },
    analyse: async () => ({ ok: true, suggestions: [MISSING] }),
    later: () => () => undefined,
    feedback: () => undefined,
    reportFailures: () => undefined,
    resume: async () => ({ ok: true, suggestions: [] }),
    profile: () => 'general',
    newId: () => 'doc-1',
    hasToken: () => token.present,
    ...over
  } as SessionPorts
}

describe('session token notice', () => {
  it('reports a missing token as soon as the session exists and tells the listeners when a token arrives', () => {
    const token = { present: false }
    const session = createSession(portsWith({}, token))
    let heard = 0
    session.subscribe(() => heard++)
    expect(session.state().tokenMissing).toBe(true)
    token.present = true
    session.tokenChanged()
    expect(session.state().tokenMissing).toBe(false)
    expect(heard).toBe(1)
  })
})

describe('session discard', () => {
  const MISSING_TOO = change('d', 'El tren no llegó', 'llegó', 'vino')

  /** A session whose analysis finds two suggestions that are not in the note, and the timers it asked for. */
  async function withTwoFailed(saved: { review?: Review }) {
    const timers: Array<{ run: () => void; ms: number; cancelled: boolean }> = []
    const session = createSession(portsWith(saved, { present: true }, {
      analyse: async () => ({ ok: true, suggestions: [MISSING, MISSING_TOO] }),
      later: (run, ms) => {
        const timer = { run, ms, cancelled: false }
        timers.push(timer)
        return () => void (timer.cancelled = true)
      }
    }))
    await session.analyse()
    return { session, timers }
  }

  it('removes a not-applied card from the review and from the saved review file, and offers to undo it', async () => {
    const saved: { review?: Review } = {}
    const { session } = await withTwoFailed(saved)
    expect(session.state().review?.cards.map((card) => card.status)).toEqual(['not-applied', 'not-applied'])
    await session.discard(['c'])
    expect(session.state().review?.cards.map((card) => card.id)).toEqual(['d'])
    expect(saved.review?.cards.map((card) => card.id)).toEqual(['d'])
    expect(session.state().undo).toEqual({ message: '1 sugerencia descartada' })
  })

  it('discards several not-applied cards at once and brings them all back on undo, in the file as well', async () => {
    const saved: { review?: Review } = {}
    const { session } = await withTwoFailed(saved)
    await session.discard(['c', 'd'])
    expect(session.state().review?.cards).toEqual([])
    expect(session.state().undo).toEqual({ message: '2 sugerencias descartadas' })
    await session.undoDiscard()
    expect(session.state().review?.cards.map((card) => card.id)).toEqual(['c', 'd'])
    expect(saved.review?.cards.map((card) => card.id)).toEqual(['c', 'd'])
    expect(session.state().undo).toBeUndefined()
  })

  it('stops offering the undo after six seconds, and when a new analysis replaces the review', async () => {
    const { session, timers } = await withTwoFailed({})
    await session.discard(['c', 'd'])
    expect(timers.map((timer) => timer.ms)).toEqual([6000])
    timers[0]?.run()
    expect(session.state().undo).toBeUndefined()
    await session.undoDiscard()
    expect(session.state().review?.cards).toEqual([])

    await session.analyse()
    await session.discard(['c'])
    expect(session.state().undo).toBeDefined()
    await session.analyse()
    expect(session.state().undo).toBeUndefined()
    expect(timers[1]?.cancelled).toBe(true)
  })
})

describe('session selection analysis', () => {
  const start = NOTE_TEXT.indexOf('Llegamos')
  const selection = { from: start, to: start + 'Llegamos tarde a la estación.'.length }

  it('sends only the selected text, marks the suggestions at the note offsets and keeps the pending cards outside the selection', async () => {
    const saved: { review?: Review } = {}
    const sent: string[] = []
    const note = fakeNote(NOTE_TEXT)
    const first = createSession(portsWith(saved, { present: true }, {
      note: () => note.handle,
      analyse: async (input) => (sent.push(input.text), { ok: true, suggestions: [change('a', 'El viaje fue largo', 'largo', 'extenso')] })
    }))
    await first.analyse()

    const selected = fakeNote(NOTE_TEXT, selection)
    selected.marks.push(...note.marks)
    const session = createSession(portsWith(saved, { present: true }, {
      note: () => selected.handle,
      analyse: async (input) => (sent.push(input.text), { ok: true, suggestions: [change('b', 'Llegamos tarde a la estación', 'tarde', 'temprano')] })
    }))
    await session.analyse()

    expect(sent).toEqual([NOTE_TEXT, 'Llegamos tarde a la estación.'])
    expect(saved.review?.cards.map((card) => [card.id, card.status])).toEqual([['a', 'pending'], ['b', 'pending']])
    expect(selected.marks).toEqual([
      { id: 'a', from: NOTE_TEXT.indexOf('largo'), to: NOTE_TEXT.indexOf('largo') + 5 },
      { id: 'b', from: NOTE_TEXT.indexOf('tarde'), to: NOTE_TEXT.indexOf('tarde') + 5 }
    ])
  })

  it('tells what is selected so the pane can show it, and nothing when nothing is', () => {
    const selected = fakeNote(NOTE_TEXT, selection)
    const session = createSession(portsWith({}, { present: true }, { note: () => selected.handle }))
    expect(session.state().selection).toEqual({ chars: 'Llegamos tarde a la estación.'.length, preview: 'Llegamos tarde a la estación.' })
    const none = createSession(portsWith({}, { present: true }))
    expect(none.state().selection).toBeUndefined()
  })
})

describe('session feedback', () => {
  const SUGGESTION = change('a', 'El viaje fue largo', 'largo', 'extenso')

  /** A session whose note holds the suggestion and whose feedback is recorded. */
  async function analysed(sent: unknown[][]) {
    const note = fakeNote(NOTE_TEXT)
    const session = createSession(portsWith({}, { present: true }, {
      note: () => note.handle,
      analyse: async () => ({ ok: true, suggestions: [SUGGESTION] }),
      feedback: (...args) => void sent.push(args)
    }))
    await session.analyse()
    return session
  }

  it('sends the action and the comment once the author accepted or rejected the suggestion', async () => {
    const sent: unknown[][] = []
    const accepted = await analysed(sent)
    await accepted.accept('a', 'Me gusta.')
    const rejected = await analysed(sent)
    await rejected.reject('a', undefined)
    expect(sent).toEqual([['a', 'accept', 'Me gusta.'], ['a', 'reject', undefined]])
  })

  it('sends nothing when the accept could not be applied or the card was already settled', async () => {
    const sent: unknown[][] = []
    const session = await analysed(sent)
    await session.reject('a')
    await session.reject('a')
    await session.accept('a')
    expect(sent).toEqual([['a', 'reject', undefined]])

    const edited = fakeNote('Otra cosa distinta.\n')
    const stale = createSession(portsWith({}, { present: true }, {
      note: () => edited.handle,
      analyse: async () => ({ ok: true, suggestions: [SUGGESTION] }),
      feedback: (...args) => void sent.push(args)
    }))
    await stale.analyse()
    await stale.accept('a')
    expect(sent).toHaveLength(1)
  })
})

describe('session failure reporting', () => {
  it('hands the hub the cards that could not be placed once the analysis is placed', async () => {
    const reported: Array<[string, string[]]> = []
    const session = createSession(portsWith({}, { present: true }, { reportFailures: (documentId, cards) => void reported.push([documentId, cards.map((card) => card.id)]) }))
    await session.analyse()
    expect(reported).toEqual([['doc-1', ['c']]])
  })
})

describe('session failed analysis', () => {
  const SUGGESTION = change('a', 'El viaje fue largo', 'largo', 'extenso')

  it('shows a failure that can be retried instead of a plain message, and retrying the whole analysis sends the text again', async () => {
    const answers = [{ ok: false as const, message: 'No se pudo iniciar el análisis: caído', retry: { kind: 'analysis' as const } }, { ok: true as const, suggestions: [SUGGESTION] }]
    const note = fakeNote(NOTE_TEXT)
    const session = createSession(portsWith({}, { present: true }, { note: () => note.handle, analyse: async () => answers.shift()! }))
    await session.analyse()
    expect(session.state().failure).toEqual({ message: 'No se pudo iniciar el análisis: caído', retry: 'analysis' })
    expect(session.state().message).toBeUndefined()
    await session.retry()
    expect(session.state().failure).toBeUndefined()
    expect(session.state().review?.cards.map((card) => card.id)).toEqual(['a'])
  })

  it('retries only the reading when the hub already holds the analysis, in the selection it was started for', async () => {
    const start = NOTE_TEXT.indexOf('Llegamos')
    const asked: string[] = []
    const selected = fakeNote(NOTE_TEXT, { from: start, to: start + 'Llegamos tarde a la estación.'.length })
    const session = createSession(portsWith({}, { present: true }, {
      note: () => selected.handle,
      analyse: async () => ({ ok: false, message: 'La consulta falló', retry: { kind: 'query', analysisId: 'an-1' } }),
      resume: async (id) => (asked.push(id), { ok: true, suggestions: [change('b', 'Llegamos tarde a la estación', 'tarde', 'temprano')] })
    }))
    await session.analyse()
    expect(session.state().failure?.retry).toBe('query')
    await session.retry()
    expect(asked).toEqual(['an-1'])
    expect(selected.marks).toEqual([{ id: 'b', from: NOTE_TEXT.indexOf('tarde'), to: NOTE_TEXT.indexOf('tarde') + 5 }])
  })

  it('leaves a failure that cannot be retried as a message and drops the failure when another note comes to the front', async () => {
    const open = { path: 'a.md' }
    const failing = createSession(portsWith({}, { present: true }, { analyse: async () => ({ ok: false, message: 'El documento está vacío.' }) }))
    await failing.analyse()
    expect(failing.state().failure).toBeUndefined()
    expect(failing.state().message).toBe('El documento está vacío.')

    const session = createSession(portsWith({}, { present: true }, {
      note: () => ({ ...fakeNote('Otro texto.').handle, path: open.path }),
      analyse: async () => ({ ok: false, message: 'caído', retry: { kind: 'analysis' } })
    }))
    await session.analyse()
    open.path = 'b.md'
    await session.restore()
    expect(session.state().failure).toBeUndefined()
  })
})

describe('session note title', () => {
  it('sends the name of the note with its text', async () => {
    const titles: Array<string | undefined> = []
    const session = createSession(portsWith({}, { present: true }, { analyse: async (input) => (titles.push(input.title), { ok: true, suggestions: [] }) }))
    await session.analyse()
    expect(titles).toEqual(['a'])
  })
})

describe('session renamed note', () => {
  it('moves the saved review to the new path and keeps showing the review under it', async () => {
    const moves: string[][] = []
    const saves: string[] = []
    const open = { path: 'a.md' }
    const session = createSession(portsWith({}, { present: true }, {
      note: () => ({ ...fakeNote('Otro texto.').handle, path: open.path }),
      store: { loadReview: async () => undefined, saveReview: async (path) => void saves.push(path), moveReview: async (from, to) => void moves.push([from, to]) }
    }))
    await session.analyse()
    open.path = 'b.md'
    await session.renamed('a.md', 'b.md')
    expect(moves).toEqual([['a.md', 'b.md']])
    await session.discard(['c'])
    expect(session.state().path).toBe('b.md')
    expect(saves).toEqual(['a.md', 'b.md'])
    expect(session.state().undo).toBeDefined()
  })

  it('leaves the shown review alone when another note was renamed', async () => {
    const session = createSession(portsWith({}, { present: true }))
    await session.analyse()
    await session.renamed('x.md', 'y.md')
    expect(session.state().path).toBe('a.md')
  })
})

describe('session cancel', () => {
  it('lets the analysis in progress know it was cancelled, and forgets the cancel when the next analysis starts', async () => {
    const seen: boolean[] = []
    const gate: { release?: () => void } = {}
    let asked = 0
    const session = createSession(portsWith({}, { present: true }, {
      analyse: async (_input, cancelled) => {
        asked++
        if (asked === 1) await new Promise<void>((resolve) => (gate.release = resolve))
        seen.push(cancelled())
        return { ok: true, suggestions: [] }
      }
    }))
    const running = session.analyse()
    await new Promise((resolve) => setTimeout(resolve, 0))
    session.cancel()
    gate.release?.()
    await running
    await session.analyse()
    expect(seen).toEqual([true, false])
  })

  it('does nothing when no analysis is running', () => {
    const session = createSession(portsWith({}, { present: true }))
    expect(() => session.cancel()).not.toThrow()
  })
})

describe('session close review', () => {
  it('erases the cards of the note and its highlights, keeps the id the hub knows the note by, and says it was closed', async () => {
    const saved: { review?: Review } = {}
    const note = fakeNote(NOTE_TEXT)
    const session = createSession(portsWith(saved, { present: true }, {
      note: () => note.handle,
      analyse: async () => ({ ok: true, suggestions: [change('a', 'El viaje fue largo', 'largo', 'extenso')] })
    }))
    await session.analyse()
    await session.reject('a')
    await session.closeReview()
    expect(session.state().review).toBeUndefined()
    expect(session.state().message).toBe(REVIEW_CLOSED_MESSAGE)
    expect(note.marks).toEqual([])
    expect(saved.review).toEqual({ documentId: 'doc-1', cards: [] })

    await session.restore()
    expect(session.state().review).toBeUndefined()
  })
})

describe('session pending proposal updates', () => {
  const SUGGESTION = change('a', 'El viaje fue largo y cansado.', 'largo', 'extenso')

  /** A note whose text can be changed from the test, recording every replacement the session writes. */
  function mutableNote(initial: string) {
    let text = initial
    const marks: Mark[] = []
    const replaced: Array<{ from: number; to: number; text: string }> = []
    const handle: NoteHandle = {
      path: 'a.md', title: 'a', text: () => text, selection: () => undefined,
      replace: (from, to, replacement) => {
        replaced.push({ from, to, text: replacement })
        text = text.slice(0, from) + replacement + text.slice(to)
      },
      markRange: (id) => marks.find((mark) => mark.id === id),
      setMarks: (next) => void marks.splice(0, marks.length, ...next),
      removeMark: (id) => void marks.splice(0, marks.length, ...marks.filter((mark) => mark.id !== id)),
      reveal: () => undefined
    }
    return { handle, marks, replaced, text: () => text, setText: (next: string) => void (text = next) }
  }

  /** A session over a mutable note that counts review saves and feedback calls. */
  async function analysed(overrides: Partial<SessionPorts> = {}, saved: { review?: Review } = {}) {
    const note = mutableNote(NOTE_TEXT)
    const saves: string[] = []
    const feedback = vi.fn()
    const failing: { count: number; fail?: number } = { count: 0 }
    const session = createSession(portsWith(saved, { present: true }, {
      note: () => note.handle,
      analyse: async () => ({ ok: true, suggestions: [SUGGESTION] }),
      feedback,
      store: {
        loadReview: async () => saved.review,
        saveReview: async (path, review) => {
          saves.push(path)
          failing.count++
          if (failing.fail === failing.count) throw new Error('disk')
          saved.review = review
        },
        moveReview: async () => undefined
      },
      ...overrides
    }) as SessionPorts)
    await session.analyse()
    saves.length = 0
    return { session, note, saves, feedback, failing }
  }

  it('updates the stored review in one write, keeps the mark and the pending state, and never writes the note', async () => {
    const saved: { review?: Review } = {}
    const { session, note, saves } = await analysed({}, saved)
    const marksBefore = structuredClone(note.marks)
    const textBefore = note.text()

    const outcome = await session.update('a', 'extenso', 'amplio', 'alternative')

    expect(outcome).toEqual({ status: 'updated' })
    expect(saves).toEqual(['a.md'])
    expect(note.text()).toBe(textBefore)
    expect(note.replaced).toEqual([])
    expect(note.marks).toEqual(marksBefore)
    expect(saved.review?.cards[0]).toMatchObject({
      id: 'a', proposed: 'amplio', initialText: 'extenso', origin: 'alternative', status: 'pending', original: 'largo'
    })
    expect(saved.review?.cards[0]).not.toHaveProperty('update')
  })

  it('returns failed and changes nothing when the stored review cannot be written', async () => {
    const saved: { review?: Review } = {}
    const { session, note, saves, failing } = await analysed({}, saved)
    const before = structuredClone(saved.review)
    failing.fail = failing.count + 1

    expect(await session.update('a', 'extenso', 'amplio', 'author')).toEqual({ status: 'failed' })
    expect(saves).toEqual(['a.md'])
    expect(session.state().review).toEqual(before)
    expect(saved.review).toEqual(before)
    expect(note.replaced).toEqual([])
  })

  it('returns conflict without writes when the mark, proposal or original text is not what the card says', async () => {
    const saved: { review?: Review } = {}
    const { session, note, saves } = await analysed({}, saved)
    note.handle.removeMark('a')
    expect(await session.update('a', 'extenso', 'amplio', 'author')).toEqual({ status: 'conflict' })
    await session.restore()
    saves.length = 0
    expect(await session.update('a', 'otra', 'amplio', 'author')).toEqual({ status: 'conflict' })
    const start = NOTE_TEXT.indexOf('largo')
    note.setText(NOTE_TEXT.replace('largo', 'amplio'))
    note.handle.setMarks([{ id: 'a', from: start, to: start + 'amplio'.length }])
    expect(await session.update('a', 'extenso', 'amplio', 'alternative')).toEqual({ status: 'conflict', text: 'amplio' })
    expect(saves).toEqual([])
    expect(note.replaced).toEqual([])
  })

  it('accepts and rejects the changed proposal, writing it on accept and reporting its text and origin', async () => {
    const acceptedSaved: { review?: Review } = {}
    const accepted = await analysed({}, acceptedSaved)
    await accepted.session.update('a', 'extenso', 'amplio', 'alternative')
    await accepted.session.accept('a', 'Bien.')
    expect(accepted.note.text()).toContain('El viaje fue amplio y cansado.')
    expect(accepted.feedback).toHaveBeenCalledWith('a', 'accept', 'Bien.', { text: 'amplio', origin: 'alternative' })

    const rejectedSaved: { review?: Review } = {}
    const rejected = await analysed({}, rejectedSaved)
    await rejected.session.update('a', 'extenso', 'amplio', 'author')
    await rejected.session.reject('a')
    expect(rejected.note.text()).toBe(NOTE_TEXT)
    expect(rejected.feedback).toHaveBeenCalledWith('a', 'reject', undefined, { text: 'amplio', origin: 'author' })
  })

  it('omits the proposal when the initial one was restored', async () => {
    const saved: { review?: Review } = {}
    const { session, feedback } = await analysed({}, saved)
    await session.update('a', 'extenso', 'amplio', 'alternative')
    await session.update('a', 'amplio', 'extenso', 'author')
    await session.accept('a')
    expect(feedback).toHaveBeenCalledWith('a', 'accept', undefined)
  })

  it('loads and works a review stored by beta.3 without update fields', async () => {
    const betaReview: Review = {
      documentId: 'doc-1',
      cards: [{
        id: 'a', category: 'estilo', type: 'track-change', context: 'El viaje fue largo y cansado.',
        anchor: 'largo', proposed: 'extenso', justification: 'Mejora el estilo.', status: 'pending', original: 'largo'
      }]
    }
    const saved: { review?: Review } = { review: betaReview }
    const note = mutableNote(NOTE_TEXT)
    const feedback = vi.fn()
    const session = createSession(portsWith(saved, { present: true }, {
      note: () => note.handle, feedback,
      store: { loadReview: async () => saved.review, saveReview: async (_path, review) => void (saved.review = review), moveReview: async () => undefined }
    }))
    await session.restore()
    expect(await session.update('a', 'extenso', 'amplio', 'author')).toEqual({ status: 'updated' })
    await session.accept('a')
    expect(note.text()).toContain('El viaje fue amplio y cansado.')
    expect(feedback).toHaveBeenCalledWith('a', 'accept', undefined, { text: 'amplio', origin: 'author' })
  })
})

describe('session resolution conflicts', () => {
  const SUGGESTION = change('a', 'El viaje fue largo y cansado.', 'largo', 'extenso')
  const CONFLICT = 'El texto cambió en el documento. No se modificó nada.'

  /** A note whose text can be changed externally, recording every replacement the session writes. */
  function mutableNote(initial: string) {
    let text = initial
    const marks: Mark[] = []
    const replaced: string[] = []
    const handle: NoteHandle = {
      path: 'a.md', title: 'a', text: () => text, selection: () => undefined,
      replace: (from, to, replacement) => {
        replaced.push(replacement)
        text = text.slice(0, from) + replacement + text.slice(to)
      },
      markRange: (id) => marks.find((mark) => mark.id === id),
      setMarks: (next) => void marks.splice(0, marks.length, ...next),
      removeMark: (id) => void marks.splice(0, marks.length, ...marks.filter((mark) => mark.id !== id)),
      reveal: () => undefined
    }
    return { handle, marks, replaced, text: () => text, setText: (next: string) => void (text = next) }
  }

  it('keeps the pending review, mark and external text with zero feedback when accept or reject conflicts', async () => {
    for (const action of ['accept', 'reject'] as const) {
      const saved: { review?: Review } = {}
      const note = mutableNote(NOTE_TEXT)
      const feedback = vi.fn()
      const saves: string[] = []
      const session = createSession(portsWith(saved, { present: true }, {
        note: () => note.handle,
        analyse: async () => ({ ok: true, suggestions: [SUGGESTION] }),
        feedback,
        store: {
          loadReview: async () => saved.review,
          saveReview: async (path, review) => {
            saves.push(path)
            saved.review = review
          },
          moveReview: async () => undefined
        }
      }) as SessionPorts)
      await session.analyse()
      await session.update('a', 'extenso', 'amplio', 'alternative')
      const start = NOTE_TEXT.indexOf('largo')
      note.setText(NOTE_TEXT.replace('largo', 'corto'))
      note.handle.setMarks([{ id: 'a', from: start, to: start + 'corto'.length }])
      saves.length = 0
      feedback.mockClear()
      const reviewBefore = structuredClone(saved.review)
      const marksBefore = structuredClone(note.marks)

      const error = await (action === 'accept' ? session.accept('a', 'Bien.') : session.reject('a', 'No.')).catch((caught) => caught)
      expect(error).toMatchObject({ message: CONFLICT, status: 'conflict' })
      expect(error).not.toHaveProperty('text')

      expect(saved.review).toEqual(reviewBefore)
      expect(session.state().review).toEqual(reviewBefore)
      expect(note.marks).toEqual(marksBefore)
      expect(note.text()).toBe(NOTE_TEXT.replace('largo', 'corto'))
      expect(saves).toEqual([])
      expect(note.replaced).toEqual([])
      expect(feedback).not.toHaveBeenCalled()
    }
  })

})
