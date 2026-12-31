import { CONFLICT_UPDATE_MESSAGE } from "./SuggestionUpdateWorkflow.constants";
import type { SuggestionConflictError } from "./SuggestionUpdateWorkflow.types";

/** Builds the refusal error, carrying known document text only when there is one. */
export function conflictError(text?: string): SuggestionConflictError {
  const error = new Error(CONFLICT_UPDATE_MESSAGE) as SuggestionConflictError;
  error.status = "conflict";
  if (text !== undefined) {
    error.text = text;
  }
  return error;
}
