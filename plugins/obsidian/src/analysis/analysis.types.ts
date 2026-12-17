import type { Hub } from '@stylistic/hub-client'
import type { HubSuggestion } from '@stylistic/hub-contract'
import type { AnalysisProfileId } from '@stylistic/core'

/** What the analysis needs from outside: the hub and a way to wait between polls. */
export interface AnalysisDeps {
  hub: Hub
  wait: (ms: number) => Promise<void>
}

/** The note to analyse: the id the hub knows it by, the analysis profile and its text. */
export interface AnalysisInput {
  documentId: string
  genre: AnalysisProfileId
  text: string
}

/** What came back: the suggestions (maybe none) and a note when part of the analysis failed, or the message that says why there was no analysis. */
export type AnalysisResult =
  | { ok: true; suggestions: HubSuggestion[]; notice?: string }
  | { ok: false; message: string }
