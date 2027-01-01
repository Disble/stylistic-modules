import { describe, expect, it } from "vitest";
import type { Suggestion } from "@stylistic/ui";
import { proposalOfEntry, proposalText } from "../SuggestionProposal.helpers";

/** Builds one suggestion fixture. */
function suggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s1",
    context: "El perro corre.",
    anchor: "perro",
    suggestedText: "gato",
    justification: "Mas preciso",
    category: "Claridad",
    severity: "medium",
    type: "track-change",
    ...overrides,
  };
}

describe("SuggestionProposal helpers", () => {
  it("reads the card proposal", () => {
    expect(proposalText(suggestion({ type: "comment-only", suggestedText: undefined }))).toBe("");
    expect(proposalText(suggestion())).toBe("gato");
    expect(proposalText(suggestion({ suggestedText: undefined }))).toBe("");
  });

  it("reports the proposal for feedback only when it differs from the initial one", () => {
    expect(proposalOfEntry(undefined)).toBeUndefined();
    expect(proposalOfEntry({ suggestion: suggestion() })).toBeUndefined();
    expect(
      proposalOfEntry({ initialText: "gato", suggestion: suggestion({ suggestedText: "gato" }) })
    ).toBeUndefined();
    expect(
      proposalOfEntry({ initialText: "gato", suggestion: suggestion({ suggestedText: undefined }) })
    ).toEqual({ text: "", origin: "author" });
    expect(
      proposalOfEntry({
        initialText: "gato",
        origin: "alternative",
        suggestion: suggestion({ suggestedText: "turquesa" }),
      })
    ).toEqual({ text: "turquesa", origin: "alternative" });
  });
});
