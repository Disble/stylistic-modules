import { describe, expect, it } from "vitest";
import type { Suggestion } from "@stylistic/ui";
import {
  documentProposal,
  originalMatchesAnchor,
  proposalOfEntry,
  proposalOutputText,
  proposalText,
  recoveryFound,
} from "../SuggestionProposal.helpers";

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
  it("reads the card proposal and the visible text applying it produces", () => {
    expect(proposalText(suggestion({ type: "comment-only", suggestedText: undefined }))).toBe("");
    expect(proposalText(suggestion())).toBe("gato");
    expect(proposalText(suggestion({ suggestedText: undefined }))).toBe("");
    expect(proposalOutputText(suggestion(), "texto", "original")).toBe("texto");
    expect(
      proposalOutputText(
        suggestion({ type: "comment-only", suggestedText: undefined }),
        "texto",
        "original"
      )
    ).toBe("");
    expect(
      proposalOutputText(suggestion({ suggestedText: "**perro**" }), "**perro**", "perro")
    ).toBe("perro");
    expect(proposalOutputText(suggestion({ suggestedText: "*perro*" }), "*perro*", "perro")).toBe(
      "perro"
    );
    expect(proposalOutputText(suggestion({ suggestedText: "" }), "", "perro")).toBe("");
    expect(
      proposalOutputText(
        suggestion({ suggestedText: "A *partial* text" }),
        "A *partial* text",
        "perro"
      )
    ).toBe("A *partial* text");
  });

  it("reads the document proposal and adapts it to recovery input", () => {
    expect(documentProposal({ present: false, original: "unknown" }, suggestion())).toBeUndefined();
    expect(
      documentProposal(
        { present: true, proposal: "gato", originalText: "perro", original: "intact" },
        suggestion()
      )
    ).toBe("gato");
    expect(
      documentProposal(
        { present: true, proposal: undefined, originalText: "perro", original: "intact" },
        suggestion()
      )
    ).toBe("perro");
    expect(
      documentProposal(
        { present: true, proposal: undefined, originalText: "perro", original: "intact" },
        suggestion({ type: "comment-only", suggestedText: undefined })
      )
    ).toBeUndefined();
    expect(recoveryFound({ present: false, original: "intact" })).toEqual({ original: "intact" });
    expect(
      recoveryFound({ present: true, proposal: "gato", originalText: "perro", original: "intact" })
    ).toEqual({ proposal: "gato", original: "intact" });
    expect(
      recoveryFound({
        present: true,
        proposal: undefined,
        originalText: "perro",
        original: "intact",
      })
    ).toEqual({ proposal: "perro", original: "intact" });
    expect(recoveryFound({ present: true, original: "intact" })).toEqual({ original: "intact" });
  });

  it("matches original text by placement equivalence and refuses explicit changed status", () => {
    const target = suggestion();
    expect(
      originalMatchesAnchor(target, {
        present: true,
        originalText: "perro",
        original: "intact",
      })
    ).toBe(true);
    expect(
      originalMatchesAnchor(target, {
        present: true,
        originalText: "pe  rro",
        original: "intact",
      })
    ).toBe(true);
    expect(originalMatchesAnchor(target, { present: true, original: "intact" })).toBe(true);
    expect(
      originalMatchesAnchor(target, {
        present: true,
        originalText: "gris",
        original: "intact",
      })
    ).toBe(false);
    expect(
      originalMatchesAnchor(target, {
        present: true,
        originalText: "perro",
        original: "changed",
      })
    ).toBe(false);
    expect(
      originalMatchesAnchor(target, {
        present: true,
        originalText: "perro",
        original: "unknown",
      })
    ).toBe(false);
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
