import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserCorrectionPreferencesError, getTaskpaneShellState, resetTaskpaneShellState } from '@stylistic/ui'
import type { HttpRequest, Hub } from '@stylistic/hub-client'
import { createHubAccess } from '../hubGuard/hubGuard'
import { expectedProof } from '../hubGuard/hubGuard.helpers'
import type { Card } from '../review/review.types'
import type { Session, SessionState } from '../session/session.types'
import { createPaneActions } from './paneActions'

/** A card of an invented note. */
function card(id: string, status: Card['status']): Card {
  return { id, category: 'estilo', type: 'track-change', context: 'c', anchor: 'a', proposed: 'b', justification: 'j', status }
}

/** The state after the card was settled; a card the review holds as not applied stays so. */
function settled(state: SessionState, id: string, status: Card['status']): SessionState {
  return state.review?.cards.some((found) => found.id === id && found.status === 'not-applied') ? state : { ...state, review: { documentId: 'd', cards: [card(id, status)] } }
}

/** A session that records what the pane asks of it and answers with the state the test sets. */
function setup(state: Partial<SessionState> = {}, hub: Partial<Hub> | null = {}) {
  const calls: Array<[string, ...unknown[]]> = []
  let current: SessionState = { busy: false, tokenMissing: false, ...state }
  const record = (name: string, change?: (...args: never[]) => void) => (...args: never[]) => (calls.push([name, ...args]), change?.(...args), Promise.resolve())
  const session = {
    state: () => current,
    accept: record('accept', (id: string) => (current = settled(current, id, 'accepted'))),
    reject: record('reject', (id: string) => (current = settled(current, id, 'rejected'))),
    reveal: (id: string) => void calls.push(['reveal', id]),
    discard: record('discard'),
    undoDiscard: record('undoDiscard'),
    closeReview: record('closeReview'),
    analyse: record('analyse'),
    retry: record('retry'),
    cancel: () => void calls.push(['cancel'])
  } as unknown as Session
  const store = { saveProfile: vi.fn(async () => undefined), saveReportFailures: vi.fn(async () => undefined), loadReportFailures: vi.fn(async () => false) }
  const setProfile = vi.fn()
  const actions = createPaneActions({ session, hub: () => (hub ? (hub as Hub) : undefined), store, profile: () => 'ensayo-academico', setProfile })
  return { actions, calls, store, setProfile }
}

beforeEach(() => resetTaskpaneShellState())

describe('what the cards do', () => {
  it('reveals the mark of a card in the note', async () => {
    const { actions, calls } = setup()
    expect(await actions.deps.navigateToText({ id: 'a' } as never)).toEqual({ status: 'navigated' })
    expect(calls).toEqual([['reveal', 'a']])
  })

  it('accepts and rejects through the session, with the comment, and says what became of the card', async () => {
    const { actions, calls } = setup()
    expect((await actions.deps.acceptSuggestion({ id: 'a' } as never, 'Gracias')).status).toBe('accepted')
    expect((await actions.deps.rejectSuggestion({ id: 'b' } as never)).status).toBe('rejected')
    expect(calls).toEqual([['accept', 'a', 'Gracias'], ['reject', 'b', undefined]])
  })

  it('reports an accept that did not settle the card as an error, so the card goes back to the author', async () => {
    const { actions } = setup({ review: { documentId: 'd', cards: [card('a', 'not-applied')] } })
    const answer = await actions.deps.acceptSuggestion({ id: 'a' } as never)
    expect(answer.status).toBe('error')
  })

  it('discards through the session and brings the cards back with its undo', async () => {
    const { actions, calls } = setup()
    expect(await actions.deps.discardSuggestions(['a', 'b'])).toEqual([])
    await actions.deps.reinstateSuggestions([])
    expect(calls).toEqual([['discard', ['a', 'b']], ['undoDiscard']])
  })
})

describe('the questions about a card', () => {
  /** A first question about an invented card. */
  const question = { question: '¿Por qué?', card: { id: 'a', type: 'comment-only', category: 'estilo', context: 'c', anchor: 'a', justification: 'j' }, surrounding: { before: '', after: '' } } as const

  /** The plugin's guarded hub client over a fake transport that proves itself only when told to. */
  function guardedHub(isGenuine: boolean) {
    const seen: string[] = []
    const send = async (request: HttpRequest) => {
      const url = new URL(request.url)
      seen.push(`${request.method} ${url.pathname}`)
      const proof = isGenuine ? await expectedProof('token', url.searchParams.get('nonce') ?? '') : 'no'
      const body = url.pathname === '/hub-proof' ? { proof } : url.pathname.endsWith('/availability') ? { available: true } : { threadId: 't', answer: 'Sí.' }
      return { status: 200, body: JSON.stringify(body) }
    }
    return { hub: createHubAccess(send).hubFor('token'), seen }
  }

  it('checks access and asks through the guarded client, which proves the hub before the text leaves', async () => {
    const { hub, seen } = guardedHub(true)
    const { inquiries } = setup({}, hub).actions.deps
    expect(await inquiries?.canInquire()).toBe(true)
    expect(await inquiries?.inquire(question)).toEqual({ threadId: 't', answer: 'Sí.' })
    expect(seen).toEqual(['GET /hub-proof', 'GET /api/v1/inquiries/availability', 'GET /hub-proof', 'POST /api/v1/inquiries'])
  })

  it('offers nothing and sends nothing to a hub that does not prove itself, or without a token', async () => {
    const { hub, seen } = guardedHub(false)
    const unproven = setup({}, hub).actions.deps.inquiries
    expect(await unproven?.canInquire()).toBe(false)
    await expect(unproven?.inquire(question)).rejects.toThrow()
    expect(new Set(seen)).toEqual(new Set(['GET /hub-proof']))

    const tokenless = setup({}, null).actions.deps.inquiries
    expect(await tokenless?.canInquire()).toBe(false)
    await expect(tokenless?.inquire(question)).rejects.toThrow()
  })

  it('opens an original source in the system browser from the host window', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    try {
      setup().actions.deps.inquiries?.openExternal?.('https://example.org/a')
      expect(open).toHaveBeenCalledWith('https://example.org/a', '_blank', 'noopener,noreferrer')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('exposes the availability details and the progress read through the guarded hub', async () => {
    const seen: string[] = []
    const send = async (request: HttpRequest) => {
      const url = new URL(request.url)
      seen.push(request.method + ' ' + url.pathname)
      const proof = url.pathname === '/hub-proof' ? await expectedProof('token', url.searchParams.get('nonce') ?? '') : undefined
      const body = url.pathname === '/hub-proof'
        ? { proof }
        : url.pathname.endsWith('/availability')
          ? { available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }], defaultModel: 'a/one' }
          : url.pathname.indexOf('/progress/') >= 0
            ? { steps: [{ kind: 'read_card', state: 'running', durationMs: 10 }] }
            : { threadId: 't', answer: 'Sí.' }
      return { status: 200, body: JSON.stringify(body) }
    }
    const { inquiries } = setup({}, createHubAccess(send).hubFor('token')).actions.deps as {
      inquiries?: {
        inquiryAvailability?: () => Promise<unknown>
        inquiryProgress?: (id: string) => Promise<unknown>
      }
    }
    expect(await inquiries?.inquiryAvailability?.()).toEqual({
      available: true,
      progress: true,
      models: [{ id: 'a/one', name: 'Uno' }],
      defaultModel: 'a/one'
    })
    expect(await inquiries?.inquiryProgress?.('p-1')).toEqual({
      steps: [{ kind: 'read_card', state: 'running', durationMs: 10 }]
    })
    expect(seen).toEqual([
      'GET /hub-proof',
      'GET /api/v1/inquiries/availability',
      'GET /api/v1/inquiries/progress/p-1'
    ])
  })

  it('falls back to the plain availability check for a hub without details and returns no progress', async () => {
    const { inquiries } = setup({}, { canInquire: async () => true } as Hub).actions.deps as {
      inquiries?: {
        inquiryAvailability?: () => Promise<unknown>
        inquiryProgress?: (id: string) => Promise<unknown>
      }
    }
    expect(await inquiries?.inquiryAvailability?.()).toEqual({ available: true, progress: false })
    expect(await inquiries?.inquiryProgress?.('p-1')).toEqual({ steps: [] })
  })

  it('stops a question through the guarded hub', async () => {
    const seen: string[] = []
    const send = async (request: HttpRequest) => {
      const url = new URL(request.url)
      seen.push(request.method + ' ' + url.pathname)
      const proof = url.pathname === '/hub-proof' ? await expectedProof('token', url.searchParams.get('nonce') ?? '') : undefined
      return { status: request.method === 'DELETE' ? 204 : 200, body: url.pathname === '/hub-proof' ? JSON.stringify({ proof }) : request.method === 'DELETE' ? '' : JSON.stringify({ available: true }) }
    }
    const { inquiries } = setup({}, createHubAccess(send).hubFor('token')).actions.deps
    await inquiries?.inquiryStop?.('p-1')
    expect(seen).toEqual(['GET /hub-proof', 'DELETE /api/v1/inquiries/progress/p-1'])
  })

  it('asks about the card of the review itself, with its own proposal and located text', () => {
    const own = { ...card('a', 'pending'), original: 'Á' }
    const { actions } = setup({ review: { documentId: 'd', cards: [own] } })
    expect(actions.deps.inquiries?.cardOf?.('a')).toBe(own)
    expect(actions.deps.inquiries?.cardOf?.('z')).toBeUndefined()
  })
})

describe('what the pane buttons do', () => {
  it('analyses, retries and cancels through the session', async () => {
    const { actions, calls } = setup()
    await actions.app.onAnalyze()
    await actions.app.onRetryAnalysis()
    await actions.app.onRetryAnalysisQuery()
    await actions.app.onCancelAnalysis()
    expect(calls.map(([name]) => name)).toEqual(['analyse', 'retry', 'retry', 'cancel'])
  })

  it('says whether the review still has a card waiting, and closes it through the session', async () => {
    expect(await setup({ review: { documentId: 'd', cards: [card('a', 'accepted'), card('b', 'pending')] } }).actions.app.onHasPendingReviewMemory()).toBe(true)
    expect(await setup({ review: { documentId: 'd', cards: [card('a', 'accepted')] } }).actions.app.onHasPendingReviewMemory()).toBe(false)
    expect(await setup().actions.app.onHasPendingReviewMemory()).toBe(false)
    const { actions, calls } = setup()
    expect(await actions.app.onClearReviewMemory()).toBe(true)
    expect(calls).toEqual([['closeReview']])
  })
})

describe('the preferences', () => {
  const kept = { correctionInstructions: 'Frases cortas.', correctionInstructionsMaxLength: 2000 }

  it('reads the correction instructions from the hub', async () => {
    const { actions } = setup({}, { preferences: async () => kept })
    expect(await actions.app.loadPreferences()).toEqual(kept)
  })

  it('refuses to read them without a token, in the words of an unauthenticated hub', async () => {
    const { actions } = setup({}, null)
    await expect(actions.app.loadPreferences()).rejects.toMatchObject({ reason: 'unauthenticated' })
  })

  it('saves the instructions at the hub first, then the profile and the failure reporting, and tells the pane', async () => {
    const savePreferences = vi.fn(async () => kept)
    const { actions, store, setProfile } = setup({}, { savePreferences })
    const result = await actions.app.savePreferences({ correctionInstructions: 'Frases cortas.', analysisProfile: 'narrativa-literaria', reportApplyFailures: false, insertWordComments: true })
    expect(result).toEqual(kept)
    expect(savePreferences).toHaveBeenCalledWith('Frases cortas.')
    expect(setProfile).toHaveBeenCalledWith('narrativa-literaria')
    expect(store.saveProfile).toHaveBeenCalledWith('narrativa-literaria')
    expect(store.saveReportFailures).toHaveBeenCalledWith(false)
    expect(getTaskpaneShellState()).toMatchObject({ selectedGenero: 'narrativa-literaria', reportApplyFailures: false })
  })

  it('stores nothing when the hub refuses, and names the refusal by what the hub answered', async () => {
    const refuse = (error: unknown) => setup({}, { savePreferences: async () => Promise.reject(error) })
    const draft = { correctionInstructions: null, analysisProfile: 'ensayo-academico' as const, reportApplyFailures: true, insertWordComments: true }
    const unauthorised = refuse(Object.assign(new Error('x'), { status: 401 }))
    await expect(unauthorised.actions.app.savePreferences(draft)).rejects.toMatchObject({ reason: 'unauthenticated' })
    expect(unauthorised.store.saveProfile).not.toHaveBeenCalled()
    await expect(refuse(Object.assign(new Error('x'), { status: 400 })).actions.app.savePreferences(draft)).rejects.toMatchObject({ reason: 'invalid-request' })
    await expect(refuse(new Error('sin red')).actions.app.savePreferences(draft)).rejects.toBeInstanceOf(UserCorrectionPreferencesError)
    await expect(refuse(new Error('sin red')).actions.app.savePreferences(draft)).rejects.toMatchObject({ reason: 'network' })
    await expect(refuse(Object.assign(new Error('x'), { status: 500 })).actions.app.savePreferences(draft)).rejects.toMatchObject({ reason: 'unknown' })
  })

  it('refuses to save without a token', async () => {
    const { actions, store } = setup({}, null)
    await expect(actions.app.savePreferences({ correctionInstructions: null, analysisProfile: 'ensayo-academico', reportApplyFailures: true, insertWordComments: true })).rejects.toMatchObject({ reason: 'unauthenticated' })
    expect(store.saveProfile).not.toHaveBeenCalled()
  })

  it('shows the stored profile and failure-reporting choice in the settings when the pane opens', async () => {
    const { actions } = setup()
    await actions.hydrate()
    expect(getTaskpaneShellState()).toMatchObject({ selectedGenero: 'ensayo-academico', reportApplyFailures: false })
  })
})
