import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HubSuggestion } from '@stylistic/hub-contract'
import {
  acceptResultsPanelSuggestion,
  clearTaskpaneAsyncAnalysisSession,
  discardResultsPanelSuggestion,
  getResultsPanelState,
  resetResultsPanelState,
  resetTaskpaneShellState,
  setSelectionPreviewSnapshot,
  useResultsPanelStore
} from '@stylistic/ui'
import { createPaneActions } from '../paneActions/paneActions'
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
function pane(suggestions: HubSuggestion[]) {
  let text = TEXT
  const marks: Mark[] = []
  const saved: { review?: Review } = {}
  const note: NoteHandle = {
    path: 'a.md',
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
    store: { loadReview: async () => saved.review, saveReview: async (_path: string, review: Review) => void (saved.review = review), moveReview: async () => undefined },
    analyse: async () => ({ ok: true, suggestions }),
    resume: async () => ({ ok: true, suggestions: [] }),
    later: () => () => undefined,
    feedback: vi.fn(),
    reportFailures: () => undefined,
    profile: () => 'general',
    newId: () => 'doc-1',
    hasToken: () => true
  } as unknown as SessionPorts
  const session = createSession(ports)
  const actions = createPaneActions({ session, hub: () => undefined, store: { saveProfile: async () => undefined, saveReportFailures: async () => undefined, loadReportFailures: async () => true }, profile: () => 'general', setProfile: () => undefined })
  createPaneFeed({ session, deps: actions.deps, noteTitle: () => note.title }).start()
  return { session, ports, text: () => text, saved }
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
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', undefined)
  })

  it('sends the comment typed on the card with the accept', async () => {
    const { session, ports } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await session.analyse()
    useResultsPanelStore.setState((state) => ({ cards: state.cards.map((card) => ({ ...card, feedbackComment: 'Gracias' })) }))
    await acceptResultsPanelSuggestion('a')
    expect(ports.feedback).toHaveBeenCalledWith('a', 'accept', 'Gracias')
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

  it('closes the review, which empties the pane', async () => {
    const { session } = pane([change('a', 'Ellas llego tarde.', 'llego', 'llegaron')])
    await session.analyse()
    await session.closeReview()
    expect(getResultsPanelState().visible).toBe(false)
    expect(getResultsPanelState().cards).toEqual([])
  })
})
