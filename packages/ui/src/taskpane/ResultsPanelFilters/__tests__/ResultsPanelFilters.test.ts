import { describe, expect, it } from "vitest";
import type { ResultsPanelCardState } from "../../ResultsPanelStore";
import {
  computeResultsPanelChipCounts,
  selectHasSettledCards,
  selectIsReviewFinished,
  selectResultsPanelVisibleCards,
} from "../ResultsPanelFilters";

/** Builds a card with the given overrides over an active, pending, low-severity one. */
function card(id: string, overrides: Partial<ResultsPanelCardState> = {}): ResultsPanelCardState {
  return {
    cardGroup: "active",
    feedbackComment: "",
    feedbackOpen: false,
    hideActions: false,
    isFailed: false,
    isNotFoundFailure: false,
    isResolving: false,
    state: "pending",
    suggestion: {
      id,
      context: "Contexto inventado.",
      anchor: "ancla",
      suggestedText: "texto",
      justification: "Mas claro",
      category: "Claridad",
      severity: "low",
      type: "track-change",
    },
    ...overrides,
  };
}

/** Cards covering every chip bucket. */
const CARDS: readonly ResultsPanelCardState[] = [
  card("a", { suggestion: { ...card("a").suggestion, severity: "high" } }),
  card("b"),
  card("c", { cardGroup: "processed", state: "accepted" }),
  card("d", { cardGroup: "processed", state: "rejected" }),
  card("e", { cardGroup: "processed", state: "pending" }),
  card("f", { isFailed: true }),
  card("g", { isResolving: true, suggestion: { ...card("g").suggestion, severity: "medium" } }),
];

describe("ResultsPanelFilters", () => {
  it("counts every chip bucket and the total in one pass", () => {
    expect(computeResultsPanelChipCounts(CARDS)).toEqual({
      all: 7,
      high: 1,
      medium: 1,
      low: 1,
      accepted: 1,
      rejected: 1,
      failed: 2,
    });
  });

  it("shows every card under 'all' and only the matching bucket otherwise", () => {
    expect(selectResultsPanelVisibleCards(CARDS, "all")).toBe(CARDS);
    expect(selectResultsPanelVisibleCards(CARDS, "failed").map((c) => c.suggestion.id)).toEqual([
      "e",
      "f",
    ]);
    expect(selectResultsPanelVisibleCards(CARDS, "medium").map((c) => c.suggestion.id)).toEqual([
      "g",
    ]);
  });

  it("finishes the review only when the panel shows cards and none waits for the author", () => {
    const settled = [card("a", { cardGroup: "processed" }), card("b", { cardGroup: "failed" })];

    expect(selectIsReviewFinished({ cards: settled, visible: true })).toBe(true);
    expect(selectIsReviewFinished({ cards: settled, visible: false })).toBe(false);
    expect(selectIsReviewFinished({ cards: [], visible: true })).toBe(false);
    expect(selectIsReviewFinished({ cards: [card("a")], visible: true })).toBe(false);
    expect(
      selectIsReviewFinished({
        cards: [card("a", { cardGroup: "processed", isResolving: true })],
        visible: true,
      })
    ).toBe(false);
  });

  it("reports settled cards so a new analysis knows it would drop them", () => {
    expect(selectHasSettledCards([card("a")])).toBe(false);
    expect(selectHasSettledCards([card("a"), card("b", { cardGroup: "processed" })])).toBe(true);
  });
});
