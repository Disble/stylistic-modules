import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hub } from '@stylistic/hub-client'
import type { HubSuggestion } from '@stylistic/hub-contract'
import {
  acceptResultsPanelSuggestion,
  allowResultsPanelInquiryWeb,
  clearTaskpaneAsyncAnalysisSession,
  closeResultsPanelInquiry,
  discardResultsPanelSuggestion,
  editResultsPanelSuggestion,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  rejectResultsPanelSuggestion,
  resetResultsPanelState,
  restoreResultsPanel,
  resetTaskpaneShellState,
  restoreResultsPanelSuggestion,
  saveResultsPanelSuggestion,
  sendResultsPanelInquiry,
  setResultsPanelSuggestionDraft,
  useResultsPanelAlternative,
  setSelectionPreviewSnapshot,
  useResultsPanelStore
} from '@stylistic/ui'
import { createPaneActions } from '../paneActions/paneActions'
import { toLedgerEntries } from '../paneCards/paneCards'
import { createPaneFeed } from '../paneFeed/paneFeed'
import { createSession } from '../session/session'
import type { NoteHandle, SessionPorts } from '../session/session.types'
import type { Mark, Review } from '../review/review.types'

/** The invented note these tests review. */
const TEXT = 'Ellas llego tarde. Marta nadie dijo nada. Algo que no esta.\n'

/** A suggestion of an invented note. */
function change(id: string, context: string, anchor: string, suggestedText: string): HubSuggestion {
  return { id, context, anchor, suggestedText, justification: 'Mejora el texto.', category: 'estilo', severity: 'low', type: 'track-change' }
}

/** The pane over the real session, feed and actions, with a note, a store and a hub that are in memory. */
function pane(suggestions: HubSuggestion[], hub?: Partial<Hub>, initialText = TEXT) {
  let text = initialText
  const marks: Mark[] = []
  const saved: { review?: Review } = {}
  let path = 'a.md'
  const saves: string[] = []
  const feedback = vi.fn()
  const note: NoteHandle = {
    get path() {
      return path
    },
    title: 'a',
    text: () => text,
    selection: () => undefined,
    replace: (from, to, replacement) => void (text = text.slice(0, from) + replacement + text.slice(to)),
    markRange: (id) => marks.find((mark) => mark.id === id),
    setMarks: (next) => void marks.splice(0, marks.length, ...next),
    removeMark: (id) => void marks.splice(0, marks.length, ...marks.filter((mark) => mark.id !== id)),
    reveal: () => undefined
  }
  const ports = {
    note: () => note,
    store: { loadReview: async () => saved.review, saveReview: async (savePath: string, review: Review) => { saves.push(savePath); saved.review = review }, moveReview: async () => undefined },
    analyse: async () => ({ ok: true, suggestions }),
    resume: async () => ({ ok: true, suggestions: [] }),
    later: () => () => undefined,
    feedback,
    reportFailures: () => undefined,
    profile: () => 'general',
    newId: () => 'doc-1',
    hasToken: () => true
  } as unknown as SessionPorts
  const session = createSession(ports)
  const actions = createPaneActions({ session, hub: () => hub as Hub | undefined, store: { saveProfile: async () => undefined, saveReportFailures: async () => undefined, loadReportFailures: async () => true }, profile: () => 'general', setProfile: () => undefined })
  createPaneFeed({ session, deps: actions.deps, noteTitle: () => note.title }).start()
  /** Shows another note, with its own review and text. */
  const showNote = async (next: { path: string; review: Review; text: string }): Promise<void> => {
    path = next.path
    text = next.text
    saved.review = next.review
    await session.restore()
  }
  return { session, ports, deps: actions.deps, saves, feedback, marks, note, text: () => text, type: (typed: string) => void (text = typed), saved, showNote }
}

beforeEach(() => {
  resetTaskpaneShellState()
  resetResultsPanelState()
  clearTaskpaneAsyncAnalysisSession()
  setSelectionPreviewSnapshot({ hasSelection: false, charCount: 0, preview: '' })
})

describe('the pane over the real session', () => {
  it('shows the cards of an analysis, and accepting one writes the replacement into the note and settles the card', async () => {
    const { session, text, ports } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron'), change('b', 'Marta nadie dijo nada.', 'Marta nadie', 'Marta, nadie')])
    await session.analyse()
    expect(getResultsPanelState().cards.map((card) => card.suggestion.id)).toEqual(['a', 'b'])
    await acceptResultsPanelSuggestion('a')
    expect(text()).toContain('Ellas llegaron tarde.')
    expect(getResultsPanelState().cards.find((card) => card.suggestion.id === 'a')).toMatchObject({ state: 'accepted', isResolving: false })
    expect(getResultsPanelState().cards.find((card) => card.suggestion.id === 'b')).toMatchObject({ state: 'pending' })
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', undefined, undefined, undefined)
  })

  it('sends the comment typed on the card with the accept', async () => {
    const { session, ports } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await session.analyse()
    useResultsPanelStore.setState((state) => ({ cards: state.cards.map((card) => ({ ...card, feedbackComment: 'Gracias' })) }))
    await acceptResultsPanelSuggestion('a')
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', 'Gracias', undefined, undefined)
  })

  it('discards a card that was not applied, offers the undo, and brings it back', async () => {
    const { session, saved } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron'), change('z', 'No esta en la nota.', 'esta', 'está')])
    await session.analyse()
    expect(getResultsPanelState().cards.find((card) => card.suggestion.id === 'z')?.isFailed).toBe(true)
    discardResultsPanelSuggestion('z')
    await vi.waitFor(() => expect(saved.review?.cards.map((card) => card.id)).toEqual(['a']))
    expect(getResultsPanelState().cards.map((card) => card.suggestion.id)).toEqual(['a'])
    const toast = getResultsPanelState().toast
    expect(toast?.action).toBeDefined()
    toast?.action?.run()
    await vi.waitFor(() => expect(saved.review?.cards.map((card) => card.id)).toEqual(['a', 'z']))
    expect(getResultsPanelState().cards.map((card) => card.suggestion.id).sort()).toEqual(['a', 'z'])
  })

  describe('an inquiry', () => {
    /** Two suggestions of the note, and a hub that takes questions and records them. */
    const suggestions = [change('a', 'Ellas llego tarde.', 'llego', 'llegaron'), change('b', 'Marta nadie dijo nada.', 'Marta nadie', '')]
    const answering = () => {
      const inquire = vi.fn<Hub['inquire']>(async () => ({ threadId: 't', answer: 'Sí.' }))
      return {
        canInquire: async () => true,
        inquiryAvailability: async () => ({ available: true, progress: false, proposalText: true }),
        inquire
      }
    }

    /** Analyses the note and waits until the hub said that it takes questions. */
    async function analysed(hub: Partial<Hub>) {
      const shown = pane(suggestions, hub)
      await shown.session.analyse()
      await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
      return shown
    }

    it('sends the note card with its empty proposal and changes only the consulted mark in the review', async () => {
      const hub = answering()
      const { saved, text, ports } = await analysed(hub)
      const before = structuredClone(saved.review)
      openResultsPanelInquiry('b')
      editResultsPanelInquiry('¿Por qué?')
      await sendResultsPanelInquiry()
      closeResultsPanelInquiry()
      expect(hub.inquire).toHaveBeenCalledWith({
        question: '¿Por qué?',
        card: { id: 'b', type: 'track-change', category: 'estilo', severity: 'low', context: 'Marta nadie dijo nada.', anchor: 'Marta nadie', original: 'Marta nadie', suggestedText: '', justification: 'Mejora el texto.' },
        surrounding: { before: 'Ellas llego tarde. ', after: ' dijo nada. Algo que no esta.\n' }
      })
      expect(text()).toBe(TEXT)
      expect(saved.review?.cards[0]).toEqual(before?.cards[0])
      expect(saved.review?.cards.find((card) => card.id === 'b')?.consulted).toBe(true)
      expect(ports.feedback).not.toHaveBeenCalled()
    })

    it('sends the paragraph before, the current one and the dialogue after an empty line at the end of a paragraph', async () => {
      const note = 'El viaje empezó temprano.\n\nEl gato dormía junto a la ventana.\n\n—No puede ser —dijo Marta.\n'
      const hub = answering()
      const { session, text } = pane([change('c', 'El gato dormía junto a la ventana.', 'ventana.', 'puerta')], hub, note)
      await session.analyse()
      await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
      openResultsPanelInquiry('c')
      editResultsPanelInquiry('¿Por qué?')
      await sendResultsPanelInquiry()
      expect(hub.inquire).toHaveBeenCalledWith({
        question: '¿Por qué?',
        card: { id: 'c', type: 'track-change', category: 'estilo', severity: 'low', context: 'El gato dormía junto a la ventana.', anchor: 'ventana.', original: 'ventana.', suggestedText: 'puerta', justification: 'Mejora el texto.' },
        surrounding: { before: 'El viaje empezó temprano.\n\nEl gato dormía junto a la ', after: '\n\n—No puede ser —dijo Marta.\n' }
      })
      expect(text()).toBe(note)
    })

    it('repeats the question with web permission when the author allows it, keeping the draft and the note', async () => {
      const inquire = vi
        .fn<Hub['inquire']>()
        .mockResolvedValueOnce({
          threadId: 't',
          answer: 'Razón [1].',
          sources: [{ number: 1, title: 'Manual sintético', url: 'https://example.org/1', kind: 'specialist' }],
          activity: [{ tool: 'search_rae', query: 'palabra', outcome: 'ok', durationMs: 5 }],
          webSuggested: true
        })
        .mockResolvedValueOnce({
          threadId: 't',
          answer: 'Con la web [1].',
          sources: [{ number: 1, title: 'Página sintética', url: 'http://example.org/2', kind: 'web' }]
        })
      const { saved, text } = await analysed({
      canInquire: async () => true,
      inquiryAvailability: async () => ({ available: true, progress: false, proposalText: true }),
      inquire
    })
      openResultsPanelInquiry('a')
      editResultsPanelInquiry('¿Por qué?')
      await sendResultsPanelInquiry()
      editResultsPanelInquiry(' borrador ')

      const allowed = allowResultsPanelInquiryWeb()
      expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, draft: ' borrador ' })
      await allowed

      expect(inquire.mock.calls[1]).toEqual([{ threadId: 't', question: '¿Por qué?', allowWeb: true }])
      expect(getResultsPanelState().inquiry).toMatchObject({
        draft: ' borrador ',
        turns: [{ webSuggested: true }, { answer: 'Con la web [1].', webAllowed: true }]
      })
      expect(text()).toBe(TEXT)
      expect(saved.review?.cards.find((card) => card.id === 'a')?.consulted).toBe(true)
    })

    it('sends what the card holds on the first question and the follow-up, through edits and restoring', async () => {
      const inquire = vi.fn<Hub['inquire']>()
        .mockResolvedValueOnce({ threadId: 't', answer: 'Sí.' })
        .mockResolvedValueOnce({ threadId: 't', answer: 'También.' })
      const hub = {
        canInquire: async () => true,
        inquiryAvailability: async () => ({ available: true, progress: false, proposalText: true }),
        inquire
      }
      const { session, saved, text, deps } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')], hub)
      await session.analyse()
      await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))

      editResultsPanelSuggestion('a')
      setResultsPanelSuggestionDraft('a', 'turquesa')
      await saveResultsPanelSuggestion('a')
      openResultsPanelInquiry('a')
      editResultsPanelInquiry('¿Por qué?')
      await sendResultsPanelInquiry()
      expect(inquire.mock.calls[0]?.[0]).toMatchObject({
        question: '¿Por qué?',
        card: { suggestedText: 'turquesa' }
      })

      await restoreResultsPanelSuggestion('a')
      expect(saved.review?.cards[0]).toMatchObject({ proposed: 'llegaron' })
      restoreResultsPanel(toLedgerEntries(saved.review?.cards ?? []), deps, {
        review: saved.review?.documentId
      })
      await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
      editResultsPanelInquiry('¿Y ahora?')
      await sendResultsPanelInquiry()
      expect(inquire.mock.calls[1]?.[0]).toMatchObject({
        threadId: 't',
        question: '¿Y ahora?',
        currentText: 'llegaron'
      })
      expect(text()).toBe(TEXT)
    })

    it('stays open when an edit of the note takes another card out, and forgets it on another note', async () => {
      const { session, type, showNote } = await analysed(answering())
      openResultsPanelInquiry('a')
      editResultsPanelInquiry('A medias')
      type('Ellas llego tarde.\n')
      await session.restore()
      await vi.waitFor(() => expect(getResultsPanelState().cards.find((card) => card.suggestion.id === 'b')?.isFailed).toBe(true))
      expect(getResultsPanelState().inquiry?.draft).toBe('A medias')

      const other: Review = { documentId: 'doc-2', cards: [{ id: 'a', category: 'estilo', type: 'track-change', context: 'Otra nota.', anchor: 'Otra', proposed: 'La otra', justification: 'j', status: 'pending' }] }
      await showNote({ path: 'b.md', review: other, text: 'Otra nota.\n' })
      await vi.waitFor(() => expect(getResultsPanelState().cards).toHaveLength(1))
      expect(getResultsPanelState().inquiry).toBeUndefined()
    })

    it('shows a second note with the same pending card ids instead of keeping the first note conversations', async () => {
      let answer: (reply: { threadId: string; answer: string }) => void = () => undefined
      const inquiry = new Promise<{ threadId: string; answer: string }>((resolve) => {
        answer = resolve
      })
      const hub = { canInquire: async () => true, inquire: vi.fn(() => inquiry) }
      const { session, showNote } = pane(suggestions.slice(0, 1), hub)
      await session.analyse()
      await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
      const cardsShown = () => getResultsPanelState().cards.map((card) => [card.suggestion.id, card.state])
      expect(cardsShown()).toEqual([['a', 'pending']])
      const idsAndStatuses = cardsShown()
      openResultsPanelInquiry('a')
      editResultsPanelInquiry('¿Nota uno?')
      const sending = sendResultsPanelInquiry()

      const second: Review = { documentId: 'doc-2', cards: [{ id: 'a', category: 'ortografia', type: 'track-change', context: 'La casa vino.', anchor: 'vino', proposed: 'viene', justification: 'Otra razón.', original: 'viejo', status: 'pending' }] }
      await showNote({ path: 'b.md', review: second, text: 'La casa vino.\n' })
      await vi.waitFor(() => expect(getResultsPanelState()).toMatchObject({ canInquire: true, cards: [{ suggestion: { context: 'La casa vino.' } }] }))
      expect(cardsShown()).toEqual(idsAndStatuses)
      expect(getResultsPanelState().cards[0]?.suggestion).toMatchObject({ id: 'a', anchor: 'vino', context: 'La casa vino.', justification: 'Otra razón.' })
      expect(getResultsPanelState().inquiry).toBeUndefined()

      openResultsPanelInquiry('a')
      editResultsPanelInquiry('¿Nota dos?')
      answer({ threadId: 't-uno', answer: 'Respuesta de la primera nota.' })
      await sending
      await vi.waitFor(() => expect(getResultsPanelState().inquiry?.card.context).toBe('La casa vino.'))
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Nota dos?', turns: [] })
    })
  })

  it('closes the review, which empties the pane', async () => {
    const { session } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await session.analyse()
    await session.closeReview()
    expect(getResultsPanelState().visible).toBe(false)
    expect(getResultsPanelState().cards).toEqual([])
  })
})

describe('the pane updates the pending proposal through the real Obsidian entry', () => {
  it('changes the stored review and the note only on accept, with origin author or alternative, keeping the mark', async () => {
    const { session, saved, saves, text, ports } = pane([
      change('a', 'Ellas llego tarde.', 'llego', 'llegaron'),
      change('b', 'Marta nadie dijo nada.', 'nadie', 'nadie más')
    ])
    await session.analyse()
    await vi.waitFor(() => expect(getResultsPanelState().canUpdate).toBe(true))
    saves.length = 0

    editResultsPanelSuggestion('a')
    setResultsPanelSuggestionDraft('a', 'llegaron ya')
    await saveResultsPanelSuggestion('a')
    expect(saves).toEqual(['a.md'])
    expect(text()).toBe(TEXT)
    expect(saved.review?.cards[0]).toMatchObject({ proposed: 'llegaron ya', initialText: 'llegaron', origin: 'author', status: 'pending' })

    useResultsPanelAlternative('b', 'nadie más aquí')
    setResultsPanelSuggestionDraft('b', 'nadie más aquí ya')
    await saveResultsPanelSuggestion('b')
    await acceptResultsPanelSuggestion('b')
    await acceptResultsPanelSuggestion('a')

    expect(text()).toContain('Ellas llegaron ya tarde.')
    expect(text()).toContain('Marta nadie más aquí ya dijo nada.')
    expect(ports.feedback).toHaveBeenCalledWith('b', 'accept', undefined, { text: 'nadie más aquí ya', origin: 'alternative' }, undefined)
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', undefined, { text: 'llegaron ya', origin: 'author' }, undefined)
  })

  it('loads a review stored by beta.3 and lets it be edited and accepted', async () => {
    const oldReview: Review = {
      documentId: 'old',
      cards: [{ id: 'a', category: 'estilo', type: 'track-change', context: 'Ellas llego tarde.', anchor: 'llego', proposed: 'llegaron', justification: 'Mejora el texto.', status: 'pending' }]
    }
    const { session, text, saved, ports } = pane([], undefined, TEXT)
    saved.review = oldReview
    await session.restore()
    await vi.waitFor(() => expect(getResultsPanelState().canUpdate).toBe(true))
    editResultsPanelSuggestion('a')
    setResultsPanelSuggestionDraft('a', 'llegaron ya')
    await saveResultsPanelSuggestion('a')
    await acceptResultsPanelSuggestion('a')
    expect(text()).toContain('Ellas llegaron ya tarde.')
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', undefined, { text: 'llegaron ya', origin: 'author' }, undefined)
  })

  it('keeps the announcement and the focus request when Obsidian feeds a saved or restored proposal', async () => {
    const { session } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await session.analyse()
    await vi.waitFor(() => expect(getResultsPanelState().canUpdate).toBe(true))

    editResultsPanelSuggestion('a')
    setResultsPanelSuggestionDraft('a', 'llegaron ya')
    await saveResultsPanelSuggestion('a')
    await vi.waitFor(() => expect(getResultsPanelState().cards[0]).toMatchObject({
      editOpen: false,
      updateAnnouncement: 'Propuesta guardada. La sugerencia sigue pendiente.',
      suggestion: { suggestedText: 'llegaron ya' },
    }))
    expect(getResultsPanelState().cards[0]?.editFocus).toBeGreaterThan(0)

    const beforeRestore = getResultsPanelState().cards[0]?.editFocus
    await restoreResultsPanelSuggestion('a')
    await vi.waitFor(() => expect(getResultsPanelState().cards[0]).toMatchObject({
      updateAnnouncement: 'Propuesta inicial restaurada. La sugerencia sigue pendiente.',
      suggestion: { suggestedText: 'llegaron' },
    }))
    expect(getResultsPanelState().cards[0]?.editFocus).toBeGreaterThan(beforeRestore ?? 0)
  })

  it('does not retry inquiry access after editing a proposal once the hub gave a definitive denial', async () => {
    const availability = vi.fn(async () => ({ available: false, progress: false }))
    const hub = {
      canInquire: async () => false,
      inquiryAvailability: availability,
      inquire: vi.fn(),
    } as unknown as Partial<Hub>
    const { session } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')], hub)
    await session.analyse()
    await vi.waitFor(() => expect(availability).toHaveBeenCalledTimes(1))
    expect(getResultsPanelState().canInquire).toBe(false)

    editResultsPanelSuggestion('a')
    setResultsPanelSuggestionDraft('a', 'llegaron ya')
    await saveResultsPanelSuggestion('a')
    await vi.waitFor(() => expect(getResultsPanelState().cards[0]?.suggestion.suggestedText).toBe('llegaron ya'))
    await restoreResultsPanelSuggestion('a')
    await vi.waitFor(() => expect(getResultsPanelState().cards[0]?.suggestion.suggestedText).toBe('llegaron'))
    expect(availability).toHaveBeenCalledTimes(1)
  })

  it('keeps beta.3 untouched accept and reject semantics without reading the mark on reject', async () => {
    const accepted = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await accepted.session.analyse()
    accepted.type('Ellas llegó tarde. Marta nadie dijo nada. Algo que no esta.\n')
    await acceptResultsPanelSuggestion('a')
    expect(accepted.saved.review?.cards[0]).toMatchObject({ status: 'not-applied', failure: { reason: 'text-changed' } })
    expect(accepted.marks).toEqual([])
    expect(accepted.text()).toBe('Ellas llegó tarde. Marta nadie dijo nada. Algo que no esta.\n')
    expect(accepted.feedback).not.toHaveBeenCalled()

    const rejected = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await rejected.session.analyse()
    rejected.type('Ellas llegó tarde. Marta nadie dijo nada. Algo que no esta.\n')
    rejected.note.removeMark('a')
    const textReads = vi.spyOn(rejected.note, 'text')
    const markReads = vi.spyOn(rejected.note, 'markRange')
    await rejectResultsPanelSuggestion('a')
    expect(textReads).not.toHaveBeenCalled()
    expect(markReads).not.toHaveBeenCalled()
    expect(rejected.saved.review?.cards[0]?.status).toBe('rejected')
    expect(rejected.feedback).toHaveBeenCalledWith('a', 'reject', undefined, undefined, undefined)
    expect(rejected.text()).toBe('Ellas llegó tarde. Marta nadie dijo nada. Algo que no esta.\n')
  })

  it('does not send currentText in a follow-up to a hub that did not announce proposalText', async () => {
    const inquire = vi.fn<Hub['inquire']>().mockResolvedValue({ threadId: 't', answer: 'Sí.' })
    const hub = {
      canInquire: async () => true,
      inquiryAvailability: async () => ({ available: true, progress: false }),
      inquire
    } as unknown as Partial<Hub>
    const { session } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')], hub)
    await session.analyse()
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    openResultsPanelInquiry('a')
    editResultsPanelInquiry('¿Por qué?')
    await sendResultsPanelInquiry()
    editResultsPanelSuggestion('a')
    setResultsPanelSuggestionDraft('a', 'llegaron ya')
    await saveResultsPanelSuggestion('a')
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    editResultsPanelInquiry('¿Y ahora?')
    await sendResultsPanelInquiry()
    expect(inquire.mock.calls[1]?.[0]).not.toHaveProperty('currentText')
  })
})
