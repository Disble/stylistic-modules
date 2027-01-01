import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import { ResultsSummaryChips } from "../components/ResultsSummaryChips";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
import {
  acceptResultsPanelSuggestion,
  discardResultsPanelFailures,
  getResultsPanelState,
  rejectResultsPanelSuggestion,
  resetResultsPanelState,
  setResultsPanelData,
  setResultsPanelFilter,
  toggleResultsPanelFilterPanel,
} from "../ResultsPanelStore";
import {
  computeResultsPanelFilterCounts,
  selectResultsPanelVisibleCards,
} from "../ResultsPanelFilters";
import { resetTaskpaneShellState } from "../TaskpaneShellStore";
import { makeSuggestion } from "./TaskpaneTestHelper";
import type { Suggestion, SuggestionSeverity } from "../../domain/suggestion/Suggestion.types";

/** Builds panel dependencies whose actions are resolved doubles. */
function createResultsPanelDeps(): ResultsPanelDeps {
  return {
    navigateToText: vi.fn().mockResolvedValue({ status: "navigated" }),
    discardSuggestions: vi.fn().mockResolvedValue([]),
    reinstateSuggestions: vi.fn().mockResolvedValue(undefined),
    acceptSuggestion: vi.fn().mockResolvedValue({
      status: "accepted",
      trackedChangesAffected: 1,
      commentDeleted: true,
      pendingAfter: {
        pendingStylisticArtifacts: 1,
        hasPendingStylisticArtifacts: true,
        trackChangesActive: true,
      },
      documentState: "pending-review",
      feedbackStatus: "sent",
      taskpaneState: {
        documentState: "pending-review",
        showDisableTrackChangesCta: false,
        showCleanupSection: false,
      },
    }),
    rejectSuggestion: vi.fn().mockResolvedValue({
      status: "rejected",
      trackedChangesAffected: 1,
      commentDeleted: true,
      pendingAfter: {
        pendingStylisticArtifacts: 1,
        hasPendingStylisticArtifacts: true,
        trackChangesActive: true,
      },
      documentState: "pending-review",
      feedbackStatus: "sent",
      taskpaneState: {
        documentState: "pending-review",
        showDisableTrackChangesCta: false,
        showCleanupSection: false,
      },
    }),
  };
}

/** Builds a suggestion of the given category and severity with an anchor of its own. */
function suggestionOf(
  id: string,
  category: string,
  severity: SuggestionSeverity = "medium"
): Suggestion {
  return makeSuggestion({ id, category, severity, anchor: `texto-${id}` });
}

/** Fills the panel with pending suggestions of several categories and one failed. */
function seedMixedPanel(deps: ResultsPanelDeps) {
  const style = suggestionOf("est1", "estilo", "high");
  const spelling = suggestionOf("ort1", "ortografia");
  const lexicon = suggestionOf("lex1", "lexico");
  const grammar = suggestionOf("gra1", "gramatica", "low");
  const failedSuggestion = suggestionOf("nf", "ortografia");

  setResultsPanelData(
    [style, spelling, lexicon, grammar, failedSuggestion],
    {
      successCount: 4,
      failedSuggestions: [
        {
          suggestion: failedSuggestion,
          reason: "not-found",
          message: "no encontrada",
        },
      ],
      pendingAfter: {
        pendingStylisticArtifacts: 4,
        hasPendingStylisticArtifacts: true,
        trackChangesActive: true,
      },
      documentState: "pending-review",
      trackChangesActivatedForBatch: true,
      pendingComments: [],
    },
    [],
    false,
    deps
  );
}

describe("results panel filters", () => {
  beforeEach(() => {
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  afterEach(() => {
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  it("counts categories and every state, with Por revisar cards in pending", () => {
    seedMixedPanel(createResultsPanelDeps());

    const counts = computeResultsPanelFilterCounts(getResultsPanelState().cards, NO_RESULTS_FILTER);

    expect(counts.categoriesAll).toBe(5);
    expect(counts.statesAll).toBe(5);
    expect(counts.categories).toEqual({
      estilo: 1,
      puntuacion: 0,
      lexico: 1,
      gramatica: 1,
      tipografia: 0,
      ortografia: 2,
    });
    expect(counts.states).toEqual({ pending: 4, accepted: 0, rejected: 0, failed: 1 });
  });

  it("moves resolved cards into their state buckets while keeping their category", async () => {
    const deps = createResultsPanelDeps();
    seedMixedPanel(deps);

    await acceptResultsPanelSuggestion("est1");
    await rejectResultsPanelSuggestion("ort1");

    const state = getResultsPanelState();
    const allCounts = computeResultsPanelFilterCounts(state.cards, NO_RESULTS_FILTER);
    expect(allCounts.states).toEqual({ pending: 2, accepted: 1, rejected: 1, failed: 1 });
    expect(allCounts.categories.estilo).toBe(1);

    const acceptedStyle = {
      categories: ["estilo"],
      states: ["accepted"] as const,
    };
    expect(
      selectResultsPanelVisibleCards(state.cards, {
        categories: acceptedStyle.categories,
        states: [...acceptedStyle.states],
      }).map((card) => card.suggestion.id)
    ).toEqual(["est1"]);
  });

  it("combines categories and states, with no filter chosen showing every card", () => {
    seedMixedPanel(createResultsPanelDeps());
    const allCards = getResultsPanelState().cards;

    expect(selectResultsPanelVisibleCards(allCards, NO_RESULTS_FILTER)).toBe(allCards);
    expect(
      selectResultsPanelVisibleCards(allCards, {
        categories: ["estilo", "ortografia"],
        states: [],
      }).map((card) => card.suggestion.id)
    ).toEqual(["est1", "ort1", "nf"]);
    expect(
      selectResultsPanelVisibleCards(allCards, { categories: [], states: ["failed"] }).map(
        (card) => card.suggestion.id
      )
    ).toEqual(["nf"]);
    expect(
      selectResultsPanelVisibleCards(allCards, { categories: ["estilo"], states: ["failed"] })
    ).toEqual([]);
    expect(
      selectResultsPanelVisibleCards(allCards, { categories: [], states: ["pending"] }).map(
        (card) => card.suggestion.id
      )
    ).toEqual(["est1", "ort1", "lex1", "gra1"]);
    expect(
      selectResultsPanelVisibleCards(allCards, { categories: ["estilo"], states: ["pending"] }).map(
        (card) => card.suggestion.id
      )
    ).toEqual(["est1"]);
  });

  it("resets the filters and closes the panel when new pipeline data lands", () => {
    seedMixedPanel(createResultsPanelDeps());
    setResultsPanelFilter({ categories: ["estilo"], states: ["accepted"] });
    toggleResultsPanelFilterPanel();
    expect(getResultsPanelState().filterSelection).toEqual({
      categories: ["estilo"],
      states: ["accepted"],
    });
    expect(getResultsPanelState().filterPanelOpen).toBe(true);

    seedMixedPanel(createResultsPanelDeps());

    expect(getResultsPanelState().filterSelection).toEqual(NO_RESULTS_FILTER);
    expect(getResultsPanelState().filterPanelOpen).toBe(false);
  });

  it("keeps the chosen filters and open panel when a card changes or is discarded", () => {
    seedMixedPanel(createResultsPanelDeps());
    const chosen = { categories: ["estilo"], states: ["failed"] as const };
    setResultsPanelFilter({ categories: [...chosen.categories], states: [...chosen.states] });
    toggleResultsPanelFilterPanel();

    discardResultsPanelFailures();

    expect(getResultsPanelState().filterSelection).toEqual(chosen);
    expect(getResultsPanelState().filterPanelOpen).toBe(true);
  });

  it("renders the closed filter bar with removable chips for the chosen filters", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ResultsSummaryChips, {
        counts: {
          categoriesAll: 5,
          statesAll: 5,
          categories: {
            estilo: 1,
            puntuacion: 0,
            lexico: 1,
            gramatica: 1,
            tipografia: 0,
            ortografia: 2,
          },
          states: { pending: 4, accepted: 0, rejected: 0, failed: 1 },
        },
        selection: { categories: ["estilo", "ortografia"], states: ["failed"] },
        isPanelOpen: false,
        onClearSelection: () => {},
        onSelectionChange: () => {},
        onTogglePanel: () => {},
        summaryText: "Resumen accesible",
      })
    );

    expect(markup).toContain("Filtros");
    expect(markup).toContain(" (3)");
    expect(markup).toContain("Quitar filtro: Estilo");
    expect(markup).toContain("Quitar filtro: Ortografía");
    expect(markup).toContain("Quitar filtro: No aplicadas");
    expect(markup).not.toContain('data-testid="results-filter-panel"');
  });

  it("renders the open panel with every filter including zero counts", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ResultsSummaryChips, {
        counts: {
          categoriesAll: 5,
          statesAll: 5,
          categories: {
            estilo: 1,
            puntuacion: 0,
            lexico: 1,
            gramatica: 1,
            tipografia: 0,
            ortografia: 2,
          },
          states: { pending: 4, accepted: 0, rejected: 0, failed: 1 },
        },
        selection: NO_RESULTS_FILTER,
        isPanelOpen: true,
        onClearSelection: () => {},
        onSelectionChange: () => {},
        onTogglePanel: () => {},
        summaryText: "Resumen accesible",
      })
    );

    expect(markup).toContain("Tipografía");
    expect(markup).toContain("Puntuación");
    expect(markup).toContain("Por revisar");
    expect(markup).toContain("Aceptadas");
    expect(markup).toContain("Rechazadas");
    expect(markup).toContain("No aplicadas");
    expect(markup).toContain("Limpiar filtros");
  });

  it("counts a card failed for a new reason in the failed state", () => {
    const suggestion = suggestionOf("cf", "ortografia", "high");
    setResultsPanelData(
      [suggestion],
      {
        successCount: 0,
        failedSuggestions: [{ suggestion, reason: "conflict", message: "conflict" }],
        pendingAfter: {
          pendingStylisticArtifacts: 0,
          hasPendingStylisticArtifacts: false,
          trackChangesActive: true,
        },
        documentState: "pending-review",
        trackChangesActivatedForBatch: true,
        pendingComments: [],
      },
      [],
      false,
      createResultsPanelDeps()
    );

    expect(
      computeResultsPanelFilterCounts(getResultsPanelState().cards, NO_RESULTS_FILTER).states.failed
    ).toBe(1);
  });
});
