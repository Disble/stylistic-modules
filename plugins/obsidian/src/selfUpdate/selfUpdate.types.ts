/** What the self-update needs from its host. */
export interface SelfUpdatePorts {
  /** The plugin's folder, as the vault names it. */
  dir: string
  /** The version this plugin is running. */
  version: string
  /** The version in `manifest.json` on disk now, or undefined when it cannot be read. */
  diskVersion(): Promise<string | undefined>
  /** Makes Obsidian read the manifest again and load the plugin again, for this session only. */
  reload(): Promise<void>
  /** Whether an analysis is in progress. */
  busy(): boolean
  /** Calls `listener` whenever the session changes; returns how to stop. */
  subscribe(listener: () => void): () => void
  /** Runs `run` after `ms`; returns how to cancel it. */
  later(run: () => void, ms: number): () => void
}

/** Reloads the plugin once its files on disk hold another version. */
export interface SelfUpdate {
  /** Tells that the vault changed the file at `path` (vault-relative). */
  changed(path: string): void
  /** Forgets what is waiting: the plugin is unloading. */
  stop(): void
}

/** What Obsidian's plugin manager offers; it is not in the typings. */
export interface PluginManager {
  loadManifest(dir: string): Promise<void>
  disablePlugin(id: string): Promise<void>
  enablePlugin(id: string): Promise<boolean>
}

/** The vault's `raw` event, which Obsidian raises for every file change under the vault, including `.obsidian`; it is not in the typings. */
export interface RawEvents {
  on(name: 'raw', callback: (path: string) => void): import('obsidian').EventRef
}
