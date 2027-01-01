import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import type { ResultsPanelCardState } from "../../../ResultsPanelStore";

/** Mutable store states and command spies the mocked stores expose to the hook. */
const stores = vi.hoisted(() => ({
  panel: {} as Record<string, unknown>,
  queue: { isWordSlow: false },
  commands: {
    acceptResultsPanelSuggestion: vi.fn(),
    clearResultsPanelFilters: vi.fn(),
    discardResultsPanelFailures: vi.fn(),
    discardResultsPanelSuggestion: vi.fn(),
    navigateResultsPanelSuggestion: vi.fn(),
    rejectResultsPanelSuggestion: vi.fn(),
    setResultsPanelFeedbackComment: vi.fn(),
    setResultsPanelFilter: vi.fn(),
    toggleResultsPanelFeedback: vi.fn(),
    toggleResultsPanelFilterPanel: vi.fn(),
    openResultsPanelInquiry: vi.fn(),
    clearResultsPanelInquiryReturn: vi.fn(),
    cancelResultsPanelSuggestionEdit: vi.fn(),
    editResultsPanelSuggestion: vi.fn(),
    restoreResultsPanelSuggestion: vi.fn(),
    saveResultsPanelSuggestion: vi.fn(),
    setResultsPanelSuggestionDraft: vi.fn(),
  },
}));

vi.mock("../../../ResultsPanelStore", () => ({
  ...stores.commands,
  useResultsPanelStore: () => stores.panel,
}));

vi.mock("../../../HostTaskQueue", () => ({
  useHostTasksSlow: () => stores.queue.isWordSlow,
}));

vi.mock("../ResultsPanel.styles", async () => {
  const { styleSlots } = await import("../../../__tests__/StyleSlotsTestHelper");
  return { useResultsPanelStyles: () => styleSlots() };
});

import { useResultsPanel } from "../ResultsPanel.hooks";

/** Builds a minimal card of the given group and category. */
function card(
  id: string,
  cardGroup: ResultsPanelCardState["cardGroup"],
  state: ResultsPanelCardState["state"] = "pending"
): ResultsPanelCardState {
  return {
    cardGroup,
    feedbackComment: "",
    feedbackOpen: false,
    hideActions: false,
    isFailed: false,
    isNotFoundFailure: false,
    isResolving: false,
    state,
    suggestion: {
      id,
      context: "contexto",
      anchor: "de",
      suggestedText: "a",
      justification: "porque",
      category: "gramatica",
      severity: "low",
      type: "track-change",
    },
  };
}

describe("useResultsPanel", () => {
  beforeEach(() => {
    stores.queue = { isWordSlow: false };
    stores.panel = {
      filterPanelOpen: false,
      filterSelection: NO_RESULTS_FILTER,
      cards: [card("a", "active"), card("b", "active"), card("c", "processed", "accepted")],
      summaryText: "3 sugerencias",
      toast: undefined,
      visible: true,
    };
    for (const command of Object.values(stores.commands)) {
      command.mockReset();
    }
  });

  it("passes the store state through with the classes", () => {
    const view = useResultsPanel();

    expect(view).toMatchObject({
      filterSelection: NO_RESULTS_FILTER,
      filterPanelOpen: false,
      summaryText: "3 sugerencias",
      toast: undefined,
      visible: true,
      isWordSlow: false,
    });
    expect(view.cards).toBe(stores.panel.cards);
    expect(view.classes.root).toBe("root");
    expect(view.classes.sectionCount).toBe("sectionCount");
  });

  it("counts the filter groups and shows every card, grouped in sections, with no filter chosen", () => {
    const view = useResultsPanel();

    expect(view.counts.categoriesAll).toBe(3);
    expect(view.counts.statesAll).toBe(3);
    expect(view.counts.categories.gramatica).toBe(3);
    expect(view.counts.states).toEqual({ pending: 2, accepted: 1, rejected: 0, failed: 0 });
    expect(view.visibleCards).toHaveLength(3);
    expect(view.sections.map((section) => [section.id, section.count])).toEqual([
      ["active", 2],
      ["processed", 1],
    ]);
  });

  it("narrows the visible cards and sections to the chosen filters", () => {
    stores.panel = {
      ...stores.panel,
      filterSelection: { categories: [], states: ["accepted"] },
      filterPanelOpen: true,
    };

    const view = useResultsPanel();

    expect(view.visibleCards.map((visible) => visible.suggestion.id)).toEqual(["c"]);
    expect(view.sections.map((section) => section.id)).toEqual(["processed"]);
    expect(view.filterPanelOpen).toBe(true);
  });

  it("reports when Word is slow", () => {
    stores.queue = { isWordSlow: true };

    expect(useResultsPanel().isWordSlow).toBe(true);
  });

  it("offers the inquiry entry only while the hub takes questions", () => {
    expect(useResultsPanel().inquiry).toBeUndefined();

    stores.panel = { ...stores.panel, canInquire: true, inquiryReturnCardId: "a" };

    expect(useResultsPanel().inquiry).toEqual({
      returningCardId: "a",
      onOpen: stores.commands.openResultsPanelInquiry,
      onReturned: stores.commands.clearResultsPanelInquiryReturn,
    });
  });

  it("offers proposal update actions only when the host can update", () => {
    expect(useResultsPanel().update).toBeUndefined();

    stores.panel = { ...stores.panel, canUpdate: true };
    const view = useResultsPanel();

    expect(view.update).toMatchObject({
      onEdit: stores.commands.editResultsPanelSuggestion,
      onCancel: stores.commands.cancelResultsPanelSuggestionEdit,
      onTextChange: stores.commands.setResultsPanelSuggestionDraft,
    });
    view.update?.onSave("a");
    view.update?.onRestore("a");
    expect(stores.commands.saveResultsPanelSuggestion).toHaveBeenCalledWith("a");
    expect(stores.commands.restoreResultsPanelSuggestion).toHaveBeenCalledWith("a");
  });

  it("hands out the store commands for the card and filter actions", () => {
    const view = useResultsPanel();

    expect(view.acceptSuggestion).toBe(stores.commands.acceptResultsPanelSuggestion);
    expect(view.clearFilters).toBe(stores.commands.clearResultsPanelFilters);
    expect(view.discardFailures).toBe(stores.commands.discardResultsPanelFailures);
    expect(view.discardSuggestion).toBe(stores.commands.discardResultsPanelSuggestion);
    expect(view.navigateToSuggestion).toBe(stores.commands.navigateResultsPanelSuggestion);
    expect(view.rejectSuggestion).toBe(stores.commands.rejectResultsPanelSuggestion);
    expect(view.setFeedbackComment).toBe(stores.commands.setResultsPanelFeedbackComment);
    expect(view.setFilter).toBe(stores.commands.setResultsPanelFilter);
    expect(view.toggleFeedback).toBe(stores.commands.toggleResultsPanelFeedback);
    expect(view.toggleFilterPanel).toBe(stores.commands.toggleResultsPanelFilterPanel);
  });
});
