import type { AnalysisProfileId } from '@stylistic/core'
import type { AnalysisResult } from '../analysis/analysis.types'
import type { Mark, Review } from '../review/review.types'
import type { Store } from '../store/store'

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

export interface SessionPorts {
  /** The note of the last Markdown editor the author used, if any is open. */
  note(): NoteHandle | undefined
  store: Pick<Store, 'loadReview' | 'saveReview'>
  analyse(input: { documentId: string; genre: AnalysisProfileId; text: string }): Promise<AnalysisResult>
  profile(): AnalysisProfileId
  newId(): string
}

/** What the pane shows. */
export interface SessionState {
  path?: string
  review?: Review
  busy: boolean
  message?: string
}

export interface Session {
  state(): SessionState
  subscribe(listener: () => void): () => void
  analyse(): Promise<void>
  /** Shows the saved review of the note in the editor, locating its pending cards again. */
  restore(): Promise<void>
  accept(id: string): Promise<void>
  reject(id: string): Promise<void>
  reveal(id: string): void
}
