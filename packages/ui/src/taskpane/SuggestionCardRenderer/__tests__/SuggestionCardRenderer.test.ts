import { afterEach, describe, expect, it } from "vitest";
import type { ApplySuggestionsResult } from "../../../domain/DocumentApplication.types";
import { getResultsPanelState, resetResultsPanelState } from "../../ResultsPanelStore";
import { resetTaskpaneShellState } from "../../TaskpaneShellStore";
import { makeSuggestion } from "../../__tests__/TaskpaneTestHelper";
import {
  buildApplyStatusMessage,
  buildResultsSummary,
  renderResultsPanel,
} from "../SuggestionCardRenderer";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer.types";

/** Builds an apply result with the given failures and success count. */
function applyResult(
  successCount: number,
  failures: ReadonlyArray<"not-found" | "other"> = []
): ApplySuggestionsResult {
  return {
    successCount,
    failedSuggestions: failures.map((kind, index) => ({
      suggestion: makeSuggestion({ id: `f-${index}` }),
      reason: kind === "not-found" ? "not-found" : "unexpected-error",
      message: "No se pudo aplicar.",
    })),
    pendingAfter: {
      pendingStylisticArtifacts: successCount,
      hasPendingStylisticArtifacts: successCount > 0,
      trackChangesActive: true,
    },
    documentState: "pending-review",
    trackChangesActivatedForBatch: false,
    pendingComments: [],
  } as ApplySuggestionsResult;
}

describe("SuggestionCardRenderer", () => {
  afterEach(() => {
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  it("words the status by what was applied and what was not found or failed", () => {
    expect(buildApplyStatusMessage(applyResult(2), false)).toBe(
      "2 sugerencia(s) insertada(s) como Track Changes."
    );
    expect(buildApplyStatusMessage(applyResult(2, ["not-found", "other"]), false)).toBe(
      "2 aplicada(s), 1 no encontrada(s), 1 fallida(s)."
    );
  });

  it("builds the summary sentence from the suggestions, the result and the chunk errors", () => {
    const suggestions = [makeSuggestion({ id: "a" })];

    expect(buildResultsSummary(suggestions, applyResult(1), [], false)).toEqual(expect.any(String));
  });

  it("publishes the cards into the results panel store", () => {
    const suggestions = [makeSuggestion({ id: "a" }), makeSuggestion({ id: "b" })];

    renderResultsPanel(suggestions, applyResult(2), [], false, {} as ResultsPanelDeps);

    expect(getResultsPanelState().cards.map((card) => card.suggestion.id)).toEqual(["a", "b"]);
    expect(getResultsPanelState().visible).toBe(true);
  });
});
