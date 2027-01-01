import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultsPanelCardState } from "../../../ResultsPanelStore";
import { findElements } from "../../../__tests__/ElementTreeTestHelper";
import { buildResultsPanelSections } from "../ResultsPanel.helpers";

/** Mutable hook state the mocked useResultsPanel returns. */
const hookState = vi.hoisted(() => ({ view: {} as Record<string, unknown> }));

vi.mock("../ResultsPanel.hooks", () => ({ useResultsPanel: () => hookState.view }));

import { ResultsPanel } from "../ResultsPanel";

/** Builds an active, pending card with the given id. */
function card(id: string): ResultsPanelCardState {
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
      context: "contexto",
      anchor: "de",
      suggestedText: "a",
      justification: "porque",
      category: "gramática",
      severity: "low",
      type: "track-change",
    },
  };
}

/** Builds the mocked hook view for the cards and any extra fields. */
function panelView(cards: ResultsPanelCardState[], extra: Record<string, unknown> = {}) {
  return {
    acceptSuggestion: vi.fn(),
    cards,
    classes: {},
    clearFilters: vi.fn(),
    counts: {
      categoriesAll: cards.length,
      statesAll: cards.length,
      categories: {},
      states: { accepted: 0, rejected: 0, failed: 0 },
    },
    discardFailures: vi.fn(),
    discardSuggestion: vi.fn(),
    filterPanelOpen: false,
    filterSelection: NO_RESULTS_FILTER,
    isWordSlow: false,
    navigateToSuggestion: vi.fn(),
    rejectSuggestion: vi.fn(),
    sections: buildResultsPanelSections(cards),
    setFeedbackComment: vi.fn(),
    setFilter: vi.fn(),
    summaryText: "",
    toast: undefined,
    toggleFeedback: vi.fn(),
    toggleFilterPanel: vi.fn(),
    visible: true,
    visibleCards: cards,
    ...extra,
  };
}

/** Sets the mocked hook view for the cards (all visible) and renders the panel to static markup. */
function show(cards: ResultsPanelCardState[], extra: Record<string, unknown> = {}): string {
  hookState.view = panelView(cards, extra);
  return renderToStaticMarkup(React.createElement(ResultsPanel));
}

describe("ResultsPanel states", () => {
  beforeEach(() => {
    hookState.view = {};
  });

  it("renders nothing while the panel is hidden", () => {
    expect(show([card("a")], { visible: false })).toBe("");
  });

  it("shows the summary chips only when there are cards", () => {
    expect(show([card("a")])).toContain('data-testid="results-summary-chips"');
    expect(show([])).not.toContain('data-testid="results-summary-chips"');
  });

  it("says there is nothing to show when the panel has no cards", () => {
    const markup = show([]);

    expect(markup).toContain("No hay sugerencias para mostrar.");
    expect(markup).not.toContain("Sin sugerencias en este filtro.");
  });

  it("says the filter matches nothing when cards exist but none is visible", () => {
    const markup = show([card("a")], { sections: [], visibleCards: [] });

    expect(markup).toContain("Sin sugerencias en este filtro.");
    expect(markup).not.toContain("No hay sugerencias para mostrar.");
    expect(markup).toContain("Quitar filtro");
    expect(markup).toContain('data-testid="results-filter-empty-clear"');
  });

  it("clears the filters from the empty result button", () => {
    const clearFilters = vi.fn();
    hookState.view = panelView([card("a")], {
      clearFilters,
      sections: [],
      visibleCards: [],
    });
    const tree = ResultsPanel() as React.ReactElement<Record<string, any>>;
    const [button] = findElements(
      tree,
      (element) => element.props["data-testid"] === "results-filter-empty-clear"
    );
    if (!button) throw new Error("Missing clear-filters button");

    button.props.onClick();

    expect(clearFilters).toHaveBeenCalledTimes(1);
  });

  it("tells the author that Word is slow, and only then", () => {
    expect(show([card("a")], { isWordSlow: true })).toContain('data-testid="results-word-slow"');
    expect(show([card("a")])).not.toContain('data-testid="results-word-slow"');
  });

  it("shows a toast without an action as just its message", () => {
    const markup = show([card("a")], { toast: { id: 2, message: "Listo" } });

    expect(markup).toContain("Listo");
    expect(markup).not.toContain("Deshacer");
  });
});
