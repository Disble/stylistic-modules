import { reportedStage, toReportedReason } from '@stylistic/core'
import type { Card } from '../review/review.types'
import { send } from './diagnostics.helpers'
import type { FailureReporterDeps } from './diagnostics.types'

/**
 * Reports to the hub's diagnostics log the cards that could not be placed in the note, the same way the Word add-in
 * reports its apply failures: only the reasons the hub takes, only while the author allows it, and never waiting or
 * failing. A choice that cannot be read sends nothing, because a lost report costs less than ignoring an author who turned reporting off.
 */
export function createFailureReporter(deps: FailureReporterDeps): (documentId: string, cards: ReadonlyArray<Card>) => void {
  return (documentId, cards) => {
    for (const card of cards) {
      const reason = card.failure ? toReportedReason(card.failure.reason) : undefined
      if (!card.failure || reason === undefined) continue
      const report = { suggestionId: card.id, documentId, reason, stage: reportedStage(card.failure.stage), message: card.failure.message }
      void send(deps, report)
    }
  }
}
