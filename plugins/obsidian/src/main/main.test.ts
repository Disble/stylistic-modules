import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpRequest } from '@stylistic/hub-client'
import { inquiryNotice } from '@stylistic/core'
import { editResultsPanelInquiry, getResultsPanelState, openResultsPanelInquiry, refreshResultsPanelInquiries, resetResultsPanelState, restoreResultsPanel, retryResultsPanelInquiry, sendResultsPanelInquiry, setResultsPanelInquiryModel } from '@stylistic/ui'
import type { ResultsPanelDeps } from '@stylistic/ui'
import { makeSuggestion } from '@stylistic/ui/testing'
import { expectedProof } from '../hubGuard/hubGuard.helpers'

/** What the plugin registered with the fake Obsidian. */
const registered = vi.hoisted(() => ({ data: { token: 'old-token' }, pane: undefined as unknown }))

vi.mock('obsidian', () => {
  const nothing = (): undefined => undefined
  class Plugin {
    manifest = { id: 'stylistic-obsidian', version: '0.1.0' }
    app = {
      workspace: { on: nothing, onLayoutReady: nothing, getActiveViewOfType: nothing, getLeavesOfType: () => [] },
      vault: { on: nothing, adapter: { exists: async () => false } }
    }
    loadData = async () => registered.data
    registerView = (_type: string, create: (leaf: unknown) => unknown) => void (registered.pane = create({}))
    registerEditorExtension = nothing
    registerEvent = nothing
    addRibbonIcon = nothing
    addCommand = nothing
    addSettingTab = nothing
  }
  return { Plugin, ItemView: class {}, MarkdownView: class {}, Modal: class {}, PluginSettingTab: class {}, Setting: class {}, TFile: class {}, apiVersion: '1.16.0', editorInfoField: {}, requestUrl: nothing }
})

import StylisticPlugin from './main'

/** Loads the plugin over a hub that takes questions only with the accepted token. */
async function load(accepted = 'new-token', capabilities: Record<string, unknown> = {}, replied: Record<string, unknown> = {}) {
  const plugin = new (StylisticPlugin as unknown as new () => StylisticPlugin)()
  const asked: Array<string | undefined> = []
  const sent: string[] = []
  const bodies: unknown[] = []
  const progress: string[] = []
  plugin.request = async (request: HttpRequest) => {
    const url = new URL(request.url)
    if (url.pathname === '/hub-proof') return { status: 200, body: JSON.stringify({ proof: await expectedProof(registered.data.token, url.searchParams.get('nonce') ?? '') }) }
    asked.push(request.headers['Authorization'])
    if (url.pathname.includes('/inquiries/progress/')) {
      progress.push(url.pathname)
      return { status: 200, body: JSON.stringify({ steps: [{ kind: 'read_card', state: 'running', durationMs: 10 }] }) }
    }
    if (url.pathname.endsWith('/inquiries')) {
      sent.push(url.pathname)
      bodies.push(request.body === undefined ? undefined : JSON.parse(request.body))
      return { status: 200, body: JSON.stringify({ threadId: 't', answer: 'Sí.', ...replied }) }
    }
    const allowed = request.headers['Authorization'] === `Bearer ${accepted}`
    return { status: 200, body: JSON.stringify(allowed ? { available: true, ...capabilities } : { available: false }) }
  }
  await plugin.onload()
  const { deps } = (registered.pane as { actions: { deps: ResultsPanelDeps } }).actions
  return { plugin, asked, sent, bodies, progress, deps }
}

beforeEach(() => {
  registered.data = { token: 'old-token' }
  resetResultsPanelState()
})

describe('the hub token', () => {
  it('decides again whether the pane offers questions when the hub writes another one', async () => {
    const { plugin, asked, deps } = await load()
    restoreResultsPanel([], deps)
    await vi.waitFor(() => expect(asked).toEqual(['Bearer old-token']))
    expect(getResultsPanelState().canInquire).toBe(false)

    registered.data = { token: 'new-token' }
    plugin.onExternalSettingsChange()

    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    expect(asked).toEqual(['Bearer old-token', 'Bearer new-token'])
  })

  it('sends nothing through a new token after the hub stops taking questions, keeps the draft and sends only when asked after access returns', async () => {
    const { plugin, sent, deps } = await load('old-token')
    const { canInquire, inquire } = deps.inquiries!
    // The inquiry uses the plugin's guarded client; only the session's own card lookup is left out here.
    const panelDeps = { ...deps, inquiries: { canInquire, inquire } }
    restoreResultsPanel([{ analysisId: 'a1', recordedAt: '', isSelection: false, suggestion: makeSuggestion({ id: 'a' }), review: { kind: 'pending' } }], panelDeps, { review: 'doc-1' })
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    openResultsPanelInquiry('a')
    editResultsPanelInquiry('¿Por qué?')

    registered.data = { token: 'new-token' }
    plugin.onExternalSettingsChange()
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(false))
    await sendResultsPanelInquiry()
    expect(sent).toEqual([])
    expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Por qué?', canSend: false })

    registered.data = { token: 'old-token' }
    plugin.onExternalSettingsChange()
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    expect(sent).toEqual([])
    expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Por qué?', canSend: true })
    await sendResultsPanelInquiry()
    expect(sent).toEqual(['/api/v1/inquiries'])
  })
})

describe('the hub capabilities in the real plugin wiring', () => {
  it('keeps an announced progress and model across the clients built for each operation', async () => {
    const capability = { progress: true, models: [{ id: 'a/one', name: 'Uno' }, { id: 'b/two', name: 'Dos' }], defaultModel: 'b/two' }
    const { bodies, deps } = await load('old-token', capability)
    const suggestion = makeSuggestion({ id: 'a' })
    const wired = { ...deps, inquiries: { ...deps.inquiries!, cardOf: (id: string) => (id === 'a' ? suggestion : undefined) } }
    restoreResultsPanel([{ analysisId: 'a1', recordedAt: '', isSelection: false, suggestion: suggestion, review: { kind: 'pending' } }], wired, { review: 'doc-1' })
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    openResultsPanelInquiry('a')
    setResultsPanelInquiryModel('a/one')
    editResultsPanelInquiry('¿Por qué?')
    await sendResultsPanelInquiry()
    const first = bodies[0] as { progressId?: string; model?: string }
    expect(first.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
    expect(first.model).toBe('a/one')
    editResultsPanelInquiry('¿Y si?')
    await sendResultsPanelInquiry()
    const second = bodies[1] as { threadId?: string; progressId?: string; model?: string }
    expect(second.threadId).toBe('t')
    expect(second.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
    expect(second.progressId).not.toBe(first.progressId)
    expect(second.model).toBe('a/one')
  })

  it('sends alternatives only when announced, and keeps the reply alternatives in the panel', async () => {
    const alternatives = {
      title: 'Otras formas',
      options: [{ intent: 'Mantiene el tono.', text: 'La tía Bunny estaba ebria.' }]
    }
    const { bodies, deps } = await load('old-token', { alternatives: true }, { alternatives })
    const suggestion = makeSuggestion({ id: 'a' })
    const wired = { ...deps, inquiries: { ...deps.inquiries!, cardOf: (id: string) => (id === 'a' ? suggestion : undefined) } }
    restoreResultsPanel([{ analysisId: 'a1', recordedAt: '', isSelection: false, suggestion: suggestion, review: { kind: 'pending' } }], wired, { review: 'doc-1' })
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    openResultsPanelInquiry('a')
    editResultsPanelInquiry('¿Por qué?')
    await sendResultsPanelInquiry()
    expect(bodies[0]).toMatchObject({ alternatives: true })
    expect(getResultsPanelState().inquiry?.turns[0]?.alternatives).toEqual(alternatives)
    editResultsPanelInquiry('¿Y si?')
    await sendResultsPanelInquiry()
    expect(bodies[1]).toMatchObject({ threadId: 't', alternatives: true })
  })

  it('sends no alternatives to a hub that did not announce them', async () => {
    const { bodies, deps } = await load('old-token', {})
    const suggestion = makeSuggestion({ id: 'a' })
    const wired = { ...deps, inquiries: { ...deps.inquiries!, cardOf: (id: string) => (id === 'a' ? suggestion : undefined) } }
    restoreResultsPanel([{ analysisId: 'a1', recordedAt: '', isSelection: false, suggestion: suggestion, review: { kind: 'pending' } }], wired, { review: 'doc-1' })
    await vi.waitFor(() => expect(getResultsPanelState().canInquire).toBe(true))
    openResultsPanelInquiry('a')
    editResultsPanelInquiry('¿Por qué?')
    await sendResultsPanelInquiry()
    editResultsPanelInquiry('¿Y si?')
    await sendResultsPanelInquiry()
    expect(bodies[0]).not.toHaveProperty('alternatives')
    expect(bodies[1]).not.toHaveProperty('alternatives')
  })
})


/** The real timer, kept so a fake-timer test can let the hub proof finish. */
const realSetTimeout = globalThis.setTimeout.bind(globalThis)

/** Lets a real asynchronous operation (the hub proof) finish without advancing fake timers. */
function realTurn(): Promise<void> {
  return new Promise((resolve) => realSetTimeout(resolve, 0))
}

/** Waits, with real turns and fake microtasks, until the hub request reached the injected transport. */
async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50 && !condition(); attempt++) {
    await realTurn()
    await vi.advanceTimersByTimeAsync(0)
  }
}

/** Builds a pending ledger entry for one invented suggestion. */
function entry(id: string, suggestion = makeSuggestion({ id })) {
  return { analysisId: 'a1', recordedAt: '', isSelection: false, suggestion, review: { kind: 'pending' as const } }
}

/** Loads the plugin over a transport whose inquiry answers the test controls. */
async function loadWithTransport(availability: () => { status: number; body: string } | Error, posts: unknown[] = [], proofReady: () => boolean = () => true) {
  const loaded = await load()
  const seen: string[] = []
  loaded.plugin.request = async (request: HttpRequest) => {
    const url = new URL(request.url)
    if (url.pathname === '/hub-proof') {
      if (!proofReady()) throw new Error('refused')
      return { status: 200, body: JSON.stringify({ proof: await expectedProof(registered.data.token, url.searchParams.get('nonce') ?? '') }) }
    }
    seen.push(request.method + ' ' + url.pathname)
    if (url.pathname.endsWith('/inquiries/availability')) {
      const answer = availability()
      if (answer instanceof Error) throw answer
      return answer
    }
    if (request.method === 'POST' && url.pathname.endsWith('/inquiries')) {
      posts.push(JSON.parse(request.body as string))
      return { status: 200, body: JSON.stringify({ threadId: 't1', answer: 'Porque sí.' }) }
    }
    return { status: 404, body: '{}' }
  }
  return { ...loaded, seen }
}

describe('asking again when the hub has no answer', () => {
  it('asks every five seconds after refused connections until the hub answers yes', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      let proofAttempts = 0
      let hubUp = false
      const { deps } = await loadWithTransport(
        () => {
          calls++
          return calls < 3 ? new Error('refused') : { status: 200, body: JSON.stringify({ available: true }) }
        },
        [],
        () => {
          proofAttempts++
          return hubUp
        }
      )
      restoreResultsPanel([entry('a')], deps)
      await waitFor(() => proofAttempts === 1 && vi.getTimerCount() === 1)
      expect(calls).toBe(0)
      expect(getResultsPanelState().canInquire).toBe(false)
      expect(vi.getTimerCount()).toBe(1)

      hubUp = true
      await vi.advanceTimersByTimeAsync(5000)
      await waitFor(() => calls === 1)
      expect(calls).toBe(1)
      expect(getResultsPanelState().canInquire).toBe(false)
      expect(vi.getTimerCount()).toBe(1)
      await vi.advanceTimersByTimeAsync(5000)
      await waitFor(() => calls === 2)
      expect(calls).toBe(2)
      expect(getResultsPanelState().canInquire).toBe(false)
      await vi.advanceTimersByTimeAsync(5000)
      await waitFor(() => getResultsPanelState().canInquire)
      expect(calls).toBe(3)
      expect(getResultsPanelState().canInquire).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })

  it('stops after a refused connection followed by 403 and leaves no timer', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const { deps } = await loadWithTransport(() => {
        calls++
        return calls === 1 ? new Error('refused') : { status: 403, body: JSON.stringify({ detail: 'no' }) }
      })
      restoreResultsPanel([entry('a')], deps)
      await waitFor(() => calls === 1)
      expect(calls).toBe(1)
      expect(vi.getTimerCount()).toBe(1)

      await vi.advanceTimersByTimeAsync(5000)
      expect(calls).toBe(2)
      expect(getResultsPanelState().canInquire).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(20000)
      expect(calls).toBe(2)
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })

  it('asks again after a 503 until the hub answers yes', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const { deps } = await loadWithTransport(() => {
        calls++
        return calls === 1
          ? { status: 503, body: JSON.stringify({ detail: 'restarting' }) }
          : { status: 200, body: JSON.stringify({ available: true }) }
      })
      restoreResultsPanel([entry('a')], deps)
      await waitFor(() => calls === 1)
      expect(calls).toBe(1)
      expect(vi.getTimerCount()).toBe(1)

      await vi.advanceTimersByTimeAsync(5000)
      expect(calls).toBe(2)
      expect(getResultsPanelState().canInquire).toBe(true)
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })

  it('replaces the waiting chain when a new review arrives', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const { deps } = await loadWithTransport(() => {
        calls++
        return calls === 1
          ? new Error('refused')
          : { status: 200, body: JSON.stringify({ available: true }) }
      })
      restoreResultsPanel([entry('a')], deps, { review: 'doc-1' })
      await waitFor(() => calls === 1)
      expect(calls).toBe(1)

      restoreResultsPanel([entry('b')], deps, { review: 'doc-2' })
      await vi.advanceTimersByTimeAsync(0)
      expect(calls).toBe(2)
      expect(getResultsPanelState().canInquire).toBe(true)
      await vi.advanceTimersByTimeAsync(20000)
      expect(calls).toBe(2)
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })

  it('leaves no timer when the plugin unloads during the wait', async () => {
    vi.useFakeTimers()
    try {
      const { plugin, deps, seen } = await loadWithTransport(() => new Error('refused'))
      restoreResultsPanel([entry('a')], deps)
      await waitFor(() => seen.length > 0)
      expect(vi.getTimerCount()).toBe(1)

      plugin.onunload()
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(20000)
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })

  it('keeps a draft and an open conversation while the hub is gone, sends nothing, and lets the author ask once access returns', async () => {
    vi.useFakeTimers()
    try {
      let mode: 'yes' | 'refuse' = 'yes'
      const posts: unknown[] = []
      const { deps } = await loadWithTransport(
        () => (mode === 'refuse' ? new Error('refused') : { status: 200, body: JSON.stringify({ available: true }) }),
        posts,
        () => mode === 'yes'
      )
      const suggestion = makeSuggestion({ id: 'a' })
      const wired = { ...deps, inquiries: { ...deps.inquiries!, cardOf: (id: string) => (id === 'a' ? suggestion : undefined) } }
      restoreResultsPanel([entry('a', suggestion)], wired)
      await waitFor(() => getResultsPanelState().canInquire)
      expect(getResultsPanelState().canInquire).toBe(true)

      openResultsPanelInquiry('a')
      editResultsPanelInquiry('¿Por qué?')
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Por qué?', canSend: true })

      mode = 'refuse'
      refreshResultsPanelInquiries()
      await vi.advanceTimersByTimeAsync(0)
      expect(getResultsPanelState().canInquire).toBe(false)
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Por qué?', canSend: false })
      await sendResultsPanelInquiry()
      expect(posts).toEqual([])

      mode = 'yes'
      await vi.advanceTimersByTimeAsync(5000)
      expect(getResultsPanelState().canInquire).toBe(true)
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: '¿Por qué?', canSend: true })
      await sendResultsPanelInquiry()
      await vi.advanceTimersByTimeAsync(0)
      expect(posts).toHaveLength(1)

      editResultsPanelInquiry('¿Y ahora?')
      mode = 'refuse'
      await sendResultsPanelInquiry()
      await vi.advanceTimersByTimeAsync(0)
      const history = getResultsPanelState().inquiry?.history ?? []
      const failed = history[history.length - 1]
      expect(failed).toMatchObject({ kind: 'attempt', attempt: { failure: { kind: 'connection' } } })
      expect(failed?.kind === 'attempt' ? inquiryNotice(failed.attempt.failure, undefined, []).title : '').toBe('Se cortó la conexión')
      expect(posts).toHaveLength(1)

      mode = 'yes'
      await retryResultsPanelInquiry()
      await vi.advanceTimersByTimeAsync(0)
      expect(posts).toHaveLength(2)
      const finished = getResultsPanelState().inquiry?.history ?? []
      expect(finished[finished.length - 1]).toMatchObject({ kind: 'turn' })
    } finally {
      resetResultsPanelState()
      vi.useRealTimers()
    }
  })
})
