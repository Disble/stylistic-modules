/** The failure reasons the hub's apply-failure log takes. */
export type ReportedApplyFailureReason = 'not-found' | 'covered-by-existing-cc' | 'command-error'

/** Which search failed, or `'unknown'` when the add-in did not say. */
export type ReportedApplyFailureStage = 'context' | 'anchor' | 'unknown'

/** One suggestion that did not reach the document, with its reason already mapped for the hub. */
export interface ApplyFailureReport {
  suggestionId: string
  documentId: string
  reason: ReportedApplyFailureReason
  stage?: 'context' | 'anchor' | 'unknown'
  message: string
  /** Ids of the suggestions already marked when this one failed. */
  appliedBefore?: ReadonlyArray<string>
}

/** The add-in and the Word that took the report. */
export interface ApplyFailureHost {
  addinVersion: string
  platform: string
  version: string
}

/** `POST /diagnostics/apply-failures` request body. */
export interface ApplyFailureBody {
  suggestionId: string
  documentId: string
  reason: ReportedApplyFailureReason
  stage: ReportedApplyFailureStage
  message: string
  appliedBefore?: string[]
  addinVersion: string
  host: { platform: string; version: string }
}
