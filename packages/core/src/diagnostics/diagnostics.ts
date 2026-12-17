import type { ApplyFailureBody, ApplyFailureHost, ApplyFailureReport, ReportedApplyFailureReason, ReportedApplyFailureStage } from './diagnostics.types'
import {
  APPLY_FAILURE_MESSAGE_MAX_LENGTH,
  APPLY_FAILURE_LABEL_MAX_LENGTH,
  APPLY_FAILURE_APPLIED_BEFORE_MAX_COUNT,
  APPLY_FAILURE_UNKNOWN_LABEL
} from './diagnostics.constants'

/**
 * What the hub is told for a failure reason, or undefined when it is not reported. A text the paragraph no longer
 * holds or holds more than once counts as not found; a conflict or a cross-paragraph edit is the document's
 * shape, not a locate failure.
 */
export function toReportedReason(reason: string): ReportedApplyFailureReason | undefined {
  switch (reason) {
    case 'not-found':
    case 'ambiguous':
    case 'paragraph-changed':
      return 'not-found'
    case 'covered-by-existing-cc':
    case 'command-error':
      return reason
    default:
      return undefined
  }
}

/** The stage a report carries: the one given, or `'unknown'`. */
export function reportedStage(stage: 'context' | 'anchor' | 'unknown' | undefined): ReportedApplyFailureStage {
  return stage || APPLY_FAILURE_UNKNOWN_LABEL
}

/** A value trimmed and cut to `maxLength`; `'unknown'` when nothing is left. */
export function applyFailureLabel(value: string, maxLength: number): string {
  const trimmed = (value || '').replace(/^\s+|\s+$/g, '')
  return trimmed === '' ? APPLY_FAILURE_UNKNOWN_LABEL : trimmed.slice(0, maxLength)
}

/** The hub body for one report, within the contract's limits. */
export function buildApplyFailureBody(report: ApplyFailureReport, host: ApplyFailureHost): ApplyFailureBody {
  const body: ApplyFailureBody = {
    suggestionId: report.suggestionId,
    documentId: report.documentId,
    reason: report.reason,
    stage: reportedStage(report.stage),
    message: applyFailureLabel(report.message, APPLY_FAILURE_MESSAGE_MAX_LENGTH),
    addinVersion: applyFailureLabel(host.addinVersion, APPLY_FAILURE_LABEL_MAX_LENGTH),
    host: {
      platform: applyFailureLabel(host.platform, APPLY_FAILURE_LABEL_MAX_LENGTH),
      version: applyFailureLabel(host.version, APPLY_FAILURE_LABEL_MAX_LENGTH)
    }
  }
  if (report.appliedBefore && report.appliedBefore.length > 0) {
    body.appliedBefore = report.appliedBefore.slice(-APPLY_FAILURE_APPLIED_BEFORE_MAX_COUNT)
  }
  return body
}
