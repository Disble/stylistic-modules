import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpRequest } from '@stylistic/hub-client'
import { editResultsPanelInquiry, getResultsPanelState, openResultsPanelInquiry, resetResultsPanelState, restoreResultsPanel, sendResultsPanelInquiry, setResultsPanelInquiryModel } from '@stylistic/ui'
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
