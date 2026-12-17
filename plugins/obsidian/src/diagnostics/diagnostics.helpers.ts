import { buildApplyFailureBody } from '@stylistic/core'
import type { FailureReporterDeps } from './diagnostics.types'

/** Sends one report when allowed. */
export async function send(deps: FailureReporterDeps, report: Parameters<typeof buildApplyFailureBody>[0]): Promise<void> {
  try {
    if (!(await deps.enabled())) return
    await deps.hub()?.reportApplyFailure(buildApplyFailureBody(report, deps.host))
  } catch {
    // A report that cannot be sent is not worth telling the author.
  }
}
