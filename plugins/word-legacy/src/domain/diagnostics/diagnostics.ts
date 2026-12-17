import { toReportedReason, buildApplyFailureBody as buildBody } from '@stylistic/core'
import type { ApplyFailureBody } from '../hubWire/hubWire.types'
import type { ApplyFailure, DiagnosticsContext } from './diagnostics.types'

/** The hub body for one failure, within the contract's limits; undefined when the reason is not reported or there is no document id. */
export function buildApplyFailureBody(failure: ApplyFailure, documentId: string, context: DiagnosticsContext): ApplyFailureBody | undefined {
  const reason = toReportedReason(failure.reason)
  if (reason === undefined || !documentId) return undefined
  return buildBody(
    { suggestionId: failure.suggestionId, documentId: documentId, reason: reason, stage: failure.stage, message: failure.message, appliedBefore: failure.appliedBefore },
    context
  )
}
