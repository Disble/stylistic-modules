import { addressText } from "@stylistic/core";
import type { AddressOutcome } from "@stylistic/core";
import type { SuggestionApplicationFailure } from "../../DocumentApplication.types";
import type { Suggestion } from "../../suggestion/Suggestion.types";
import { buildAnalysisText } from "../buildAnalysisText";
import type {
  AddressedSuggestion,
  AddressingResult,
  DocumentSnapshot,
} from "../DocumentSnapshot.types";

/**
 * Places each suggestion at one exact span of one paragraph of the snapshot,
 * or refuses it (the rules are shared with the legacy add-in). Suggestions are
 * judged in the order received; a conflict is decided only against suggestions
 * already addressed.
 */
export function addressSuggestions(
  snapshot: DocumentSnapshot,
  suggestions: Suggestion[]
): AddressingResult {
  const analysis = buildAnalysisText(snapshot);
  const outcomes = addressText(analysis, suggestions);
  const addressed: AddressedSuggestion[] = [];
  const failures: SuggestionApplicationFailure[] = [];

  suggestions.forEach((suggestion, index) => {
    const outcome = outcomes[index] as AddressOutcome;
    if (outcome.placed === false) {
      const { reason, message, stage } = outcome;
      failures.push({ suggestion, reason, message, ...(stage && { locateFailure: { stage } }) });
      return;
    }

    const paragraph = analysis.paragraphs[outcome.paragraph];
    addressed.push({
      suggestion,
      address: {
        paragraphKey: paragraph.key,
        offset: outcome.span.start - paragraph.start,
        length: outcome.span.end - outcome.span.start,
      },
      targetText: analysis.text.slice(outcome.span.start, outcome.span.end),
    });
  });

  return { addressed, failures };
}
