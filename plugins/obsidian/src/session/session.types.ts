import type { AnalysisProfileId } from '@stylistic/core'
import type { AnalysisInput, AnalysisResult } from '../analysis/analysis.types'
import type { Card } from '../review/review.types'
import type { Filter } from '../filters/filters.types'
import type { Mark, Review, Selection } from '../review/review.types'
import type { SendFeedback } from '../feedback/feedback.types'
import type { Store } from '../store/store.types'

/** The note open in an editor, as the session needs it. Offsets are in the editor's text. */
export interface NoteHandle {
  path: string
  /** The note's name without its extension. */
  title: string
  text(): string
  /** What the author has selected; undefined when nothing is. `from` is an offset in `text()`. */
  selection(): Selection | undefined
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
  store: Pick<Store, 'loadReview' | 'saveReview' | 'moveReview'>
  analyse(input: AnalysisInput, cancelled: () => boolean): Promise<AnalysisResult>
  /** Reads again an analysis the hub already holds, without sending the text. */
  resume(analysisId: string, cancelled: () => boolean): Promise<AnalysisResult>
  /** Tells the hub about the cards that could not be placed. */
  reportFailures(documentId: string, cards: ReadonlyArray<Card>): void
  profile(): AnalysisProfileId
  newId(): string
  /** Runs `run` after `ms` milliseconds; the returned function cancels it. */
  later(run: () => void, ms: number): () => void
  /** Tells the hub what the author did with a suggestion. */
  feedback: SendFeedback
  /** Whether the plugin holds the hub token. */
  hasToken(): boolean
}

/** What is selected in the open note, as the pane shows it: how long it is and its beginning. */
export interface SelectionPreview {
  chars: number
  preview: string
}

/** What the pane shows. */
export interface SessionState {
  path?: string
  review?: Review
  busy: boolean
  message?: string
  /** The analysis failed and the author can try again: what to say and what retrying does. */
  failure?: { message: string; retry: 'analysis' | 'query' }
  /** The notice that cards were discarded, while the author can still undo it. */
  undo?: { message: string }
  /** Which cards the pane shows. */
  filter: Filter
  /** What the author has selected in the open note; the analysis covers it alone. */
  selection?: SelectionPreview
  /** True while there is no hub token: the pane says so before anything is analysed. */
  tokenMissing: boolean
}

/** The review of the open note, as the pane drives it. */
export interface Session {
  state(): SessionState
  subscribe(listener: () => void): () => void
  analyse(): Promise<void>
  /** Cancels the analysis in progress: the hub is told to stop it and its suggestions are not shown. */
  cancel(): void
  /** Tries a failed analysis again: all of it, or only the reading of the analysis the hub holds. */
  retry(): Promise<void>
  /** Shows the saved review of the note in the editor, locating its pending cards again. */
  restore(): Promise<void>
  /** Accepts a card; the optional comment goes to the hub with the accept. */
  accept(id: string, comment?: string): Promise<void>
  /** Rejects a card; the optional comment goes to the hub with the reject. */
  reject(id: string, comment?: string): Promise<void>
  /** Removes a not-applied card from the review and from the saved file; the author can undo it for a few seconds. */
  discard(id: string): Promise<void>
  /** Discards every not-applied card at once. */
  discardFailures(): Promise<void>
  /** Brings back the cards the last discard removed, while it can still be undone. */
  undoDiscard(): Promise<void>
  /** The token may have changed: tells the listeners so the pane shows the right notice. */
  /** Chooses which cards the pane shows. */
  setFilter(filter: Filter): void
  /** Erases the review of the open note, its cards and highlights, and starts again; the note's text is not touched. */
  closeReview(): Promise<void>
  tokenChanged(): void
  /** A note was renamed: its saved review follows it, and the pane keeps showing it if it is the open one. */
  renamed(from: string, to: string): Promise<void>
  /** The author's selection in the editor changed: tells the listeners so the pane shows it. */
  selectionChanged(): void
  reveal(id: string): void
}

/** An analysis the hub holds whose reading failed, and what it was started for. */
export interface PendingQuery {
  analysisId: string
  documentId: string
  selection: Selection | undefined
}
