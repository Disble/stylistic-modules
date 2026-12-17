import type {
  ApplyFailureReport,
  SuggestionApplicationFailure,
} from "../../DocumentApplication.types";
import type { IApplyFailureDiagnosticsPort } from "../../ports";
import { reportedStage, toReportedReason } from "@stylistic/core";

/**
 * Reports the apply failures the hub's log takes, through the diagnostics
 * port, with what the adapter observed when it failed.
 *
 * Fire-and-forget: the reports are not awaited, so diagnostics never delay or
 * change the apply outcome. Skipped when the document has no id, because the
 * hub needs one to file the report.
 */
export function reportApplyFailures(
  port: IApplyFailureDiagnosticsPort,
  documentId: string | undefined,
  failures: readonly SuggestionApplicationFailure[]
): void {
  if (!documentId) {
    return;
  }

  for (const failure of failures) {
    const reason = toReportedReason(failure.reason);
    if (reason === undefined) {
      continue;
    }

    const diagnosis = failure.locateFailure;
    const report: ApplyFailureReport = {
      suggestionId: failure.suggestion.id,
      documentId,
      reason,
      stage: reportedStage(diagnosis?.stage),
      message: failure.message,
      ...(failure.appliedBefore === undefined ? {} : { appliedBefore: failure.appliedBefore }),
    };
    void port.reportApplyFailure(report);
  }
}
