import { describe, expect, it } from "vitest";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import type { ResultsFilterState } from "@stylistic/core";
import type { ResultsPanelCardState } from "../../ResultsPanelStore";
import {
  computeResultsPanelFilterCounts,
  selectHasSettledCards,
  selectIsReviewFinished,
  selectResultsPanelVisibleCards,
} from "../ResultsPanelFilters";

/** Builds a card with the given overrides over an active, pending, low-severity one. */
function card(id: string, overrides: Partial<ResultsPanelCardState> = {}): ResultsPanelCardState {
  const base: ResultsPanelCardState = {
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
      category: "estilo",
      severity: "low",
      type: "track-change",
    },
  };
  const suggestion = overrides.suggestion ?? base.suggestion;
  return { ...base, ...overrides, suggestion };
}

/** Cards covering pending, resolving, processed, failed and unknown categories. */
const CARDS: readonly ResultsPanelCardState[] = [
  card("pending-style", {
    suggestion: { ...card("x").suggestion, id: "pending-style", category: "Estilo" },
  }),
  card("resolving-style", {
    cardGroup: "processed",
    isResolving: true,
    suggestion: { ...card("x").suggestion, id: "resolving-style", category: "estilo" },
  }),
  card("accepted-grammar", {
    cardGroup: "processed",
    state: "accepted",
    suggestion: { ...card("x").suggestion, id: "accepted-grammar", category: "gramática" },
  }),
  card("rejected-spelling", {
    cardGroup: "processed",
    state: "rejected",
    suggestion: { ...card("x").suggestion, id: "rejected-spelling", category: "Ortografía" },
  }),
  card("failed-unknown", {
    cardGroup: "failed",
    isFailed: true,
    state: "accepted",
    suggestion: { ...card("x").suggestion, id: "failed-unknown", category: "Cohesión" },
  }),
  card("processed-pending", {
    cardGroup: "processed",
    state: "pending",
    suggestion: { ...card("x").suggestion, id: "processed-pending", category: "estilo" },
  }),
];

describe("ResultsPanelFilters", () => {
  it("maps each card to its decision state, with Por revisar as pending and the existing processed and failed buckets", () => {
    const idsFor = (states: readonly ResultsFilterState[]) =>
      selectResultsPanelVisibleCards(CARDS, { categories: [], states }).map(
        (entry) => entry.suggestion.id
      );

    expect(idsFor(["pending"])).toEqual(["pending-style"]);
    expect(idsFor(["accepted"])).toEqual(["accepted-grammar"]);
    expect(idsFor(["rejected"])).toEqual(["rejected-spelling"]);
    expect(idsFor(["failed"])).toEqual(["failed-unknown", "processed-pending"]);
    expect(idsFor(["pending", "accepted"])).toEqual(["pending-style", "accepted-grammar"]);
  });

  it("counts categories and states across both facets, ignoring unknown categories and cards without a state", () => {
    const counts = computeResultsPanelFilterCounts(CARDS, NO_RESULTS_FILTER);

    expect(counts.categoriesAll).toBe(6);
    expect(counts.statesAll).toBe(6);
    expect(counts.categories.estilo).toBe(3);
    expect(counts.categories.gramatica).toBe(1);
    expect(counts.categories.ortografia).toBe(1);
    expect(counts.categories.tipografia).toBe(0);
    expect(counts.states).toEqual({ pending: 1, accepted: 1, rejected: 1, failed: 2 });
  });

  it("shows every card by default and combines categories with states otherwise", () => {
    expect(selectResultsPanelVisibleCards(CARDS, NO_RESULTS_FILTER)).toBe(CARDS);

    const chosen = { categories: ["estilo", "gramatica"], states: ["failed"] as const };
    expect(
      selectResultsPanelVisibleCards(CARDS, { ...chosen, states: [...chosen.states] })
    ).toEqual([CARDS[5]]);
    expect(
      selectResultsPanelVisibleCards(CARDS, { categories: ["estilo"], states: [] }).map(
        (entry) => entry.suggestion.id
      )
    ).toEqual(["pending-style", "resolving-style", "processed-pending"]);
  });

  it("counts respecting the other group, with Todas as the total under it", () => {
    const counts = computeResultsPanelFilterCounts(CARDS, {
      categories: ["estilo"],
      states: ["failed"],
    });

    expect(counts.categoriesAll).toBe(2);
    expect(counts.categories.estilo).toBe(1);
    expect(counts.categories.ortografia).toBe(0);
    expect(counts.statesAll).toBe(3);
    expect(counts.states).toEqual({ pending: 1, accepted: 0, rejected: 0, failed: 1 });
  });

  it("shows Por revisar cards under pending and combines them with a category", () => {
    expect(
      selectResultsPanelVisibleCards(CARDS, { categories: [], states: ["pending"] }).map(
        (entry) => entry.suggestion.id
      )
    ).toEqual(["pending-style"]);
    expect(
      selectResultsPanelVisibleCards(CARDS, { categories: ["estilo"], states: ["pending"] }).map(
        (entry) => entry.suggestion.id
      )
    ).toEqual(["pending-style"]);
    expect(
      selectResultsPanelVisibleCards(CARDS, { categories: ["ortografia"], states: ["pending"] })
    ).toEqual([]);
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
