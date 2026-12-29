import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpRequest } from '@stylistic/hub-client'
import { getResultsPanelState, resetResultsPanelState, restoreResultsPanel } from '@stylistic/ui'
import type { ResultsPanelDeps } from '@stylistic/ui'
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

/** Loads the plugin over a hub that takes questions only from the token `new-token`. */
async function load() {
  const plugin = new (StylisticPlugin as unknown as new () => StylisticPlugin)()
  const asked: Array<string | undefined> = []
  plugin.request = async (request: HttpRequest) => {
    const url = new URL(request.url)
    if (url.pathname === '/hub-proof') return { status: 200, body: JSON.stringify({ proof: await expectedProof(registered.data.token, url.searchParams.get('nonce') ?? '') }) }
    asked.push(request.headers['Authorization'])
    return { status: 200, body: JSON.stringify({ available: request.headers['Authorization'] === 'Bearer new-token' }) }
  }
  await plugin.onload()
  const { deps } = (registered.pane as { actions: { deps: ResultsPanelDeps } }).actions
  return { plugin, asked, deps }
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
})
