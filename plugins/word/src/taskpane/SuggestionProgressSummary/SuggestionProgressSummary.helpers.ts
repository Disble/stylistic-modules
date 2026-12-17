import type { SuggestionActionResult } from "../../domain/suggestion/SuggestionResolutionWorkflow";
import type {
  AppliedSuggestionProgressState,
  SuggestionProgressSummaryModel,
} from "./SuggestionProgressSummary.types";

/** Counts how many applied suggestions currently belong to one progress bucket. */
export function countAppliedState(
  model: SuggestionProgressSummaryModel,
  state: AppliedSuggestionProgressState
): number {
  let count = 0;
  for (const currentState of model.appliedStates.values()) {
    if (currentState === state) {
      count += 1;
    }
  }

  return count;
}

/** Maps a document resolution outcome to a live summary bucket. */
export function mapActionStatusToProgressState(
  status: SuggestionActionResult["status"]
): AppliedSuggestionProgressState | null {
  switch (status) {
    case "accepted":
    case "rejected":
      return "resolved";
    case "identity-lost":
    case "ambiguous-location":
    case "mixed-group":
    case "cc-not-found":
      return "needs-attention";
    case "unobservable":
    case "not-found":
    case "error":
      return "pending";
  }
}
