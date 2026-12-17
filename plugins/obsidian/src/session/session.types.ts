import type { AnalysisProfileId } from '@stylistic/core'
import type { AnalysisResult } from '../analysis/analysis.types'
import type { Mark, Review } from '../review/review.types'
import type { Store } from '../store/store.types'

/** The note open in an editor, as the session needs it. Offsets are in the editor's text. */
export interface NoteHandle {
  path: string
  text(): string
  replace(from: number, to: number, text: string): void
  /** Where the mark of a card sits now, after the author's typing; undefined when it is gone. */
  markRange(id: string): { from: number; to: number } | undefined
  setMarks(marks: Mark[]): void
  removeMark(id: string): void
  reveal(id: string): void
}

/** What the session takes from the plugin: the open note, the store, the hub analysis, the profile, ids and the token. */
export interface SessionPorts {
  /** The note of the last Markdown editor the author used, if any is open. */
  note(): NoteHandle | undefined
  store: Pick<Store, 'loadReview' | 'saveReview'>
  analyse(input: { documentId: string; genre: AnalysisProfileId; text: string }): Promise<AnalysisResult>
  profile(): AnalysisProfileId
  newId(): string
  /** Whether the plugin holds the hub token. */
  hasToken(): boolean
}

/** What the pane shows. */
export interface SessionState {
  path?: string
  review?: Review
  busy: boolean
  message?: string
  /** True while there is no hub token: the pane says so before anything is analysed. */
  tokenMissing: boolean
}

/** The review of the open note, as the pane drives it. */
export interface Session {
  state(): SessionState
  subscribe(listener: () => void): () => void
  analyse(): Promise<void>
  /** Shows the saved review of the note in the editor, locating its pending cards again. */
  restore(): Promise<void>
  accept(id: string): Promise<void>
  reject(id: string): Promise<void>
  /** Removes a not-applied card from the review and from the saved file. */
  discard(id: string): Promise<void>
  /** The token may have changed: tells the listeners so the pane shows the right notice. */
  tokenChanged(): void
  reveal(id: string): void
}
