/**
 * SuggestionCardRenderer — taskpane-facing facade for results-panel publishing.
 *
 * React now owns the concrete results rendering. This module keeps only the
 * public presentation helpers used by the taskpane composition root and publishes
 * pipeline-completion payloads into `ResultsPanelStore`.
 *
 * @module SuggestionCardRenderer
 */

import { buildApplyStatusMessage as buildStatusMessage } from "@stylistic/design";
import type { ApplySuggestionsResult } from "../../domain/DocumentApplication.types";
import type { Suggestion } from "../../domain/suggestion/Suggestion.types";
import type { ResultsPanelDeps } from "./SuggestionCardRenderer.types";
import {
  buildSuggestionProgressSummaryText,
  createSuggestionProgressSummaryModel,
} from "../SuggestionProgressSummary";
import { setResultsPanelData } from "../ResultsPanelStore";

/** Builds the summary sentence displayed above the rendered suggestion list. */
export function buildResultsSummary(
  suggestions: Suggestion[],
  result: ApplySuggestionsResult,
  chunkErrors: string[],
  isSelection: boolean
): string {
  return buildSuggestionProgressSummaryText(
    createSuggestionProgressSummaryModel(suggestions, result, chunkErrors),
    isSelection
  );
}

/** Builds a natural status-bar message for mixed apply outcomes. */
export function buildApplyStatusMessage(
  result: ApplySuggestionsResult,
  isSelection: boolean
): string {
  const notFound = result.failedSuggestions.filter(
    (failure) => failure.reason === "not-found"
  ).length;

  return buildStatusMessage(
    {
      success: result.successCount,
      notFound,
      failedOther: result.failedSuggestions.length - notFound,
    },
    isSelection
  );
}

/**
 * Renders the results panel showing each suggestion and its outcome.
 * Wires all card interactions (navigation, accept, reject, feedback).
 */
export function renderResultsPanel(
  suggestions: Suggestion[],
  result: ApplySuggestionsResult,
  chunkErrors: string[],
  isSelection: boolean,
  deps: ResultsPanelDeps
): void {
  setResultsPanelData(suggestions, result, chunkErrors, isSelection, deps);
}
