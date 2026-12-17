import { describe, expect, it } from "vitest";

import { addressSuggestions } from "../addressSuggestions";
import type { DocumentSnapshot } from "../../DocumentSnapshot.types";
import type { Suggestion } from "../../../suggestion/Suggestion.types";

/** Builds a suggestion fixture, overridable per test. */
function suggestion(overrides: Partial<Suggestion> & Pick<Suggestion, "id">): Suggestion {
  return {
    context: "",
    anchor: "",
    suggestedText: "",
    justification: "why",
    category: "Estilo",
    severity: "low",
    type: "track-change",
    ...overrides,
  };
}

/** Builds a document snapshot with one paragraph per given text. */
function snapshotOf(...texts: string[]): DocumentSnapshot {
  return {
    paragraphs: texts.map((text, index) => ({
      key: `p${index}`,
      text,
      indented: false,
      pendingChanges: false,
    })),
  };
}

describe("addressSuggestions", () => {
  it("rule 1: refuses an empty anchor as a command error", () => {
    const refused = suggestion({ id: "s1", context: "Hola mundo", anchor: "" });

    const result = addressSuggestions(snapshotOf("Hola mundo"), [refused]);

    expect(result.addressed).toEqual([]);
    expect(result.failures).toEqual([
      {
        suggestion: refused,
        reason: "command-error",
        message: "Insert-only suggestions require anchor text",
      },
    ]);
  });

  it("rule 3: addresses a context found exactly, relative to its paragraph", () => {
    const first = suggestion({ id: "s1", context: "Segundo párrafo aquí", anchor: "párrafo" });

    const result = addressSuggestions(snapshotOf("Primero", "Segundo párrafo aquí"), [first]);

    expect(result.failures).toEqual([]);
    expect(result.addressed).toEqual([
      {
        suggestion: first,
        address: { paragraphKey: "p1", offset: 8, length: 7 },
        targetText: "párrafo",
      },
    ]);
  });

  it("rule 3: a context that is nowhere is not-found at the context stage", () => {
    const missing = suggestion({ id: "s1", context: "No existe", anchor: "existe" });

    const result = addressSuggestions(snapshotOf("Hola mundo"), [missing]);

    expect(result.addressed).toEqual([]);
    expect(result.failures).toEqual([
      {
        suggestion: missing,
        reason: "not-found",
        message: "Anchor no encontrado en el contexto",
        locateFailure: { stage: "context" },
      },
    ]);
  });

  it("rule 5: an anchor after the added tab is addressed relative to the paragraph's own text", () => {
    const afterTab = suggestion({ id: "s1", context: "\tHola mundo", anchor: "mundo" });
    const snapshot: DocumentSnapshot = {
      paragraphs: [{ key: "p0", text: "Hola mundo", indented: true, pendingChanges: false }],
    };

    const result = addressSuggestions(snapshot, [afterTab]);

    expect(result.failures).toEqual([]);
    expect(result.addressed).toEqual([
      {
        suggestion: afterTab,
        address: { paragraphKey: "p0", offset: 5, length: 5 },
        targetText: "mundo",
      },
    ]);
  });

  it("rule 6: a second suggestion on the same span is a conflict", () => {
    const first = suggestion({ id: "s1", context: "Hola mundo", anchor: "mundo" });
    const second = suggestion({
      id: "s2",
      context: "Hola mundo",
      anchor: "mundo",
      suggestedText: "luna",
    });

    const result = addressSuggestions(snapshotOf("Hola mundo"), [first, second]);

    expect(result.addressed).toEqual([
      {
        suggestion: first,
        address: { paragraphKey: "p0", offset: 5, length: 5 },
        targetText: "mundo",
      },
    ]);
    expect(result.failures).toEqual([
      {
        suggestion: second,
        reason: "conflict",
        message: "En conflicto con otra sugerencia del mismo texto.",
      },
    ]);
  });

  it("rule 6: two suggestions that do not overlap are both addressed", () => {
    const first = suggestion({ id: "s1", context: "Hola mundo cruel", anchor: "Hola" });
    const second = suggestion({ id: "s2", context: "Hola mundo cruel", anchor: "cruel" });

    const result = addressSuggestions(snapshotOf("Hola mundo cruel"), [first, second]);

    expect(result.failures).toEqual([]);
    expect(result.addressed).toEqual([
      {
        suggestion: first,
        address: { paragraphKey: "p0", offset: 0, length: 4 },
        targetText: "Hola",
      },
      {
        suggestion: second,
        address: { paragraphKey: "p0", offset: 11, length: 5 },
        targetText: "cruel",
      },
    ]);
  });
});
