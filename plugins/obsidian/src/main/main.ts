import { MarkdownView, Plugin, TFile, apiVersion } from 'obsidian'
import { DEFAULT_PROFILE } from '@stylistic/core'
import type { AnalysisProfileId } from '@stylistic/core'
import type { Hub } from '@stylistic/hub-client'
import { refreshResultsPanelInquiries, stopInquiryPolling } from '@stylistic/ui'
import { analyseNote, resumeAnalysis } from '../analysis/analysis'
import type { AnalysisDeps } from '../analysis/analysis.types'
import { createFailureReporter } from '../diagnostics/diagnostics'
import { marksField } from '../editorMarks/editorMarks.constants'
import { selectionWatcher } from '../editorSelection/editorSelection'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
import { sendWithObsidian } from '../hubAccess/hubAccess'
import { createHubAccess } from '../hubGuard/hubGuard'
import { tokenFrom } from '../hubGuard/hubGuard.helpers'
import type { RequestFn } from '../hubAccess/hubAccess.types'
import { createFeedback } from '../feedback/feedback'
import { createNotes } from '../notes/notes'
import { COMMAND_NAME, PANE_VIEW_TYPE, RIBBON_TITLE, PANE_ICON } from '../pane/pane.constants'
import { StylisticPane } from '../pane/pane'
import { createPaneActions } from '../paneActions/paneActions'
import { createPaneFeed } from '../paneFeed/paneFeed'
import type { PaneFeed } from '../paneFeed/paneFeed.types'
import { createSelfUpdate } from '../selfUpdate/selfUpdate'
import { versionOf } from '../selfUpdate/selfUpdate.helpers'
import type { PluginManager, RawEvents } from '../selfUpdate/selfUpdate.types'
import { createSession } from '../session/session'
import type { Session } from '../session/session.types'
import { StylisticSettingTab } from '../settingsTab/settingsTab'
import type { SettingsHost } from '../settingsTab/settingsTab.types'
import { createStore } from '../store/store'
import type { Store } from '../store/store.types'
import { OPEN_PANE_COMMAND_ID } from './main.constants'

/** The plugin: wires the hub, the store, the session, the pane, the editor highlights and the settings tab. */
export default class StylisticPlugin extends Plugin {
  /** Sends every hub request. */
  request: RequestFn = sendWithObsidian
  /** Checks the hub's identity before any request leaves with the token or a note's text. */
  private readonly access = createHubAccess((request) => this.request(request))
  private token = ''
  private profile: AnalysisProfileId = DEFAULT_PROFILE
  private store!: Store
  private session!: Session
  private feed!: PaneFeed

  async onload(): Promise<void> {
    this.token = await this.readToken()
    this.store = createStore({
      read: async (name) => {
        const path = `${this.manifest.dir}/${name}`
        return (await this.app.vault.adapter.exists(path)) ? this.app.vault.adapter.read(path) : undefined
      },
      write: (name, text) => this.app.vault.adapter.write(`${this.manifest.dir}/${name}`, text)
    })
    this.profile = await this.store.loadProfile()

    const notes = createNotes(this.app)
    this.session = createSession({
      note: () => notes.current(),
      store: this.store,
      analyse: async (input, cancelled) => {
        const deps = this.analysisDeps(cancelled)
        return deps ? analyseNote(deps, input) : { ok: false, message: MISSING_TOKEN_MESSAGE }
      },
      resume: async (analysisId, cancelled) => {
        const deps = this.analysisDeps(cancelled)
        return deps ? resumeAnalysis(deps, analysisId) : { ok: false, message: MISSING_TOKEN_MESSAGE }
      },
      reportFailures: createFailureReporter({
        hub: () => this.hub(),
        enabled: () => this.store.loadReportFailures(),
        host: { addinVersion: this.manifest.version, platform: 'Obsidian', version: apiVersion }
      }),
      profile: () => this.profile,
      newId: () => crypto.randomUUID(),
      later: (run, ms) => {
        const timer = window.setTimeout(run, ms)
        return () => window.clearTimeout(timer)
      },
      feedback: createFeedback(() => this.hub(), (message) => console.error(message)),
      hasToken: () => this.token !== ''
    })

    const actions = createPaneActions({ session: this.session, hub: () => this.hub(), store: this.store, profile: () => this.profile, setProfile: (profile) => (this.profile = profile) })
    this.feed = createPaneFeed({ session: this.session, deps: actions.deps, noteTitle: () => notes.current()?.title })

    this.registerEditorExtension(marksField)
    this.registerEditorExtension(selectionWatcher(() => this.session.selectionChanged()))
    this.registerView(PANE_VIEW_TYPE, (leaf) => new StylisticPane(leaf, this.feed, actions))
    this.addRibbonIcon(PANE_ICON, RIBBON_TITLE, () => void this.openPane())
    this.addCommand({ id: OPEN_PANE_COMMAND_ID, name: COMMAND_NAME, callback: () => void this.openPane() })
    const settings: SettingsHost = { store: this.store, profile: () => this.profile, setProfile: (profile) => (this.profile = profile), hub: () => this.hub() }
    this.addSettingTab(new StylisticSettingTab(this, settings))

    const show = (): void => {
      notes.seen()
      void this.session.restore()
    }
    this.registerEvent(this.app.workspace.on('file-open', show))
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.app.workspace.getActiveViewOfType(MarkdownView) && show()))
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => file instanceof TFile && void this.session.renamed(oldPath, file.path)))
    this.app.workspace.onLayoutReady(show)
    this.watchOwnFiles()
  }

  /** The hub installs an update by rewriting this plugin's files; Obsidian does not notice, so the plugin reloads itself. */
  private watchOwnFiles(): void {
    const dir = this.manifest.dir
    if (!dir) return
    const { id } = this.manifest
    const plugins = (this.app as unknown as { plugins: PluginManager }).plugins
    const update = createSelfUpdate({
      dir,
      version: this.manifest.version,
      diskVersion: () => this.app.vault.adapter.read(`${dir}/manifest.json`).then(versionOf, () => undefined),
      reload: async () => {
        await plugins.loadManifest(dir)
        await plugins.disablePlugin(id)
        await plugins.enablePlugin(id)
      },
      busy: () => this.session.state().busy,
      subscribe: (listener) => this.session.subscribe(listener),
      later: (run, ms) => {
        const timer = window.setTimeout(run, ms)
        return () => window.clearTimeout(timer)
      }
    })
    this.registerEvent((this.app.vault as unknown as RawEvents).on('raw', (path) => update.changed(path)))
    this.register(() => update.stop())
  }

  /** Stops every live-step timer when Obsidian unloads the plugin. */
  onunload(): void {
    stopInquiryPolling()
  }

  /** The hub writes the token into `data.json`; the plugin only reads it. */
  onExternalSettingsChange(): void {
    void this.readToken().then((token) => {
      this.token = token
      this.session.tokenChanged()
      refreshResultsPanelInquiries()
    })
  }

  private async readToken(): Promise<string> {
    return tokenFrom(await this.loadData())
  }

  private hub(): Hub | undefined {
    return this.token ? this.access.hubFor(this.token) : undefined
  }

  private analysisDeps(cancelled: () => boolean): AnalysisDeps | undefined {
    const hub = this.hub()
    return hub ? { hub, cancelled, wait: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)), report: (analysis) => this.feed.analysisProgress({ analysisId: analysis.id, progress: analysis.progress, profile: analysis.profile }) } : undefined
  }

  private async openPane(): Promise<void> {
    const { workspace } = this.app
    const leaf = workspace.getLeavesOfType(PANE_VIEW_TYPE)[0] ?? workspace.getRightLeaf(false)
    if (!leaf) return
    await leaf.setViewState({ type: PANE_VIEW_TYPE, active: true })
    await workspace.revealLeaf(leaf)
  }
}
