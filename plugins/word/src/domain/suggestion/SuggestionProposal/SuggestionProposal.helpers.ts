import type { Suggestion } from "@stylistic/ui";

/** The proposal text the card shows for a suggestion. */
export function proposalText(suggestion: Suggestion): string {
  if (suggestion.type === "comment-only") {
    return "";
  }
  return suggestion.suggestedText ?? "";
}

/** The proposal a ledger entry reports with feedback when it differs from the initial one. */
export function proposalOfEntry(
  entry:
    { initialText?: string; origin?: "alternative" | "author"; suggestion: Suggestion } | undefined
): { text: string; origin: "alternative" | "author" } | undefined {
  if (!entry || entry.initialText === undefined) {
    return undefined;
  }
  const text = entry.suggestion.suggestedText ?? "";
  if (text === entry.initialText) {
    return undefined;
  }
  return { text, origin: entry.origin ?? "author" };
}
