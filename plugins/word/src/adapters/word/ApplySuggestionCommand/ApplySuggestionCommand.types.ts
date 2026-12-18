import type { CommandResult, PendingSuggestionComment } from "@stylistic/ui";

/** Outcome of applying one suggestion, plus the comment still to insert on success. */
export type ApplySuggestionCommandResult = CommandResult & {
  pendingComment?: PendingSuggestionComment;
};
