import type { Hub, HubAnalysis } from '@stylistic/hub-client'
import type { HubSuggestion } from '@stylistic/hub-contract'
import type { AnalysisProfileId } from '@stylistic/core'

/** What the analysis needs from outside: the hub, a way to wait between polls and whether the author cancelled. */
export interface AnalysisDeps {
  hub: Hub
  wait: (ms: number) => Promise<void>
  /** Asked before each read of a running analysis. */
  cancelled: () => boolean
  /** Told each reading of the analysis the hub gives, so the pane can show where it is. */
  report?: (analysis: HubAnalysis) => void
}

/** The note to analyse: the id the hub knows it by, the analysis profile, its text and its title. */
export interface AnalysisInput {
  documentId: string
  genre: AnalysisProfileId
  text: string
  /** The note's name; the hub shows it over the analysis. */
  title?: string
}

/** How a failed analysis can be tried again: all of it, or only the reading of an analysis the hub already holds. */
type Retry = { kind: 'analysis' } | { kind: 'query'; analysisId: string }

/** What came back: the suggestions (maybe none) and a note when part of the analysis failed, or the message that says why there was no analysis and how to try again, when it can be. */
export type AnalysisResult =
  | { ok: true; suggestions: HubSuggestion[]; notice?: string }
  | { ok: false; message: string; retry?: Retry }
