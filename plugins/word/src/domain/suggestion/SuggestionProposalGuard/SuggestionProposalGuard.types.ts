import type { Suggestion, SuggestionResolutionMediatorResult } from "@stylistic/ui";

/** Inner accept/reject resolver the guard delegates to once the mark matches. */
export interface ResolutionDelegate {
  acceptSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult>;
  rejectSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult>;
}
