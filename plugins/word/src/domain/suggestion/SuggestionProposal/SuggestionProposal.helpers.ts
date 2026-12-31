import { markdownFormatting } from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";
import type { SuggestionMarkReading } from "../../ports";

/** The proposal text the card shows for a suggestion. */
export function proposalText(suggestion: Suggestion): string {
  if (suggestion.type === "comment-only") {
    return "";
  }
  return suggestion.suggestedText ?? "";
}

/** The visible text that applying a proposal writes to the mark. */
export function proposalOutputText(
  suggestion: Suggestion,
  suggestedText: string,
  originalText: string
): string {
  if (suggestion.type === "comment-only") {
    return "";
  }
  if (suggestion.anchor.length > 0 && suggestedText.length === 0) {
    return "";
  }
  if (markdownFormatting(suggestedText, suggestion.anchor)) {
    return originalText;
  }
  return suggestedText;
}

/** Whether a mark reading still carries the original text at placement for this suggestion. */
export function originalMatchesAnchor(
  suggestion: Suggestion,
  reading: SuggestionMarkReading
): boolean {
  if (reading.original !== "intact") {
    return false;
  }
  if (reading.originalText === undefined) {
    return true;
  }
  return compactWhitespace(reading.originalText) === compactWhitespace(suggestion.anchor);
}

/** Removes whitespace using the same equivalence as placement's fallback anchor search. */
function compactWhitespace(text: string): string {
  return text.replace(/\s/g, "");
}

/** The text the document currently proposes when the card can show it. */
export function documentProposal(
  reading: SuggestionMarkReading,
  suggestion: Suggestion
): string | undefined {
  if (!reading.present) {
    return undefined;
  }
  if (reading.proposal !== undefined) {
    return reading.proposal;
  }
  return suggestion.type === "comment-only" ? undefined : reading.originalText;
}

/** Adapts a mark reading to the shared recovery decision input. */
export function recoveryFound(reading: SuggestionMarkReading): {
  proposal?: string;
  original: "intact" | "changed" | "unknown";
} {
  if (!reading.present) {
    return { original: reading.original };
  }
  const found: { proposal?: string; original: "intact" | "changed" | "unknown" } = {
    original: reading.original,
  };
  if (reading.proposal !== undefined) {
    found.proposal = reading.proposal;
  } else if (reading.originalText !== undefined) {
    found.proposal = reading.originalText;
  }
  return found;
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
