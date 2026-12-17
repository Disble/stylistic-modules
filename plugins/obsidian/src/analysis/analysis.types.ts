import type { Hub } from '@stylistic/hub-client'
import type { HubSuggestion } from '@stylistic/hub-contract'
import type { AnalysisProfileId } from '@stylistic/core'

export interface AnalysisDeps {
  hub: Hub
  wait: (ms: number) => Promise<void>
}

export interface AnalysisInput {
  documentId: string
  genre: AnalysisProfileId
  text: string
}

/** What came back: the suggestions (maybe none) and a note when part of the analysis failed, or the message that says why there was no analysis. */
export type AnalysisResult =
  | { ok: true; suggestions: HubSuggestion[]; notice?: string }
  | { ok: false; message: string }
