import type { AnalysisProgressView, AnalysisSection, ResultsPanelDeps } from '@stylistic/ui'
import type { Session } from '../session/session.types'

/** What the hub reported about the analysis it is running, as each reading of it comes back. */
export interface AnalysisReport {
  analysisId: string
  /** Where the analysis is; the pass is the hub's own name for it. */
  progress: { pass: string; section: AnalysisSection } | null | undefined
  profile: AnalysisProgressView['profile']
}

/** What the feed takes from the plugin. */
export interface PaneFeedDeps {
  session: Session
  /** What the results panel does for each click on a card. */
  deps: ResultsPanelDeps
  /** The name of the open note, which the waiting screen shows. */
  noteTitle(): string | undefined
}

/** Keeps the shared pane's stores in step with the review of the open note. */
export interface PaneFeed {
  /** Shows the review as it is now and follows it; the returned function stops following. */
  start(): () => void
  /** Tells the waiting screen what the hub reports about the analysis in progress. */
  analysisProgress(report: AnalysisReport): void
}

/** What the feed saw on the last change, to tell what is new. */
export interface Seen {
  busy: boolean
  message: string | undefined
  failure: string | undefined
  tokenMissing: boolean
  selection: string | undefined
}

/** How the results panel is brought in line with the review. */
export interface ResultsPlan {
  replace: 'keep' | 'restore' | 'reset'
  /** Whether the cards stay hidden, behind the error screen of a query retry. */
  hidden: boolean
  /** How many suggestions to say the analysis placed; 0 says nothing. */
  placed: number
}
