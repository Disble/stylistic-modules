import type { Suggestion, SuggestionResolutionMediatorResult } from "@stylistic/ui";
import type { ReviewLedgerRepository } from "../ReviewLedgerRepository";

/** The Accept/Reject entry points the recording resolver wraps. */
export interface SuggestionResolver {
  acceptSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult>;
  rejectSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult>;
}

/** The ledger operations the recording resolver needs. */
export type ResolutionLedger = Pick<
  ReviewLedgerRepository,
  "recordResolutionRequest" | "recordResolution"
>;
