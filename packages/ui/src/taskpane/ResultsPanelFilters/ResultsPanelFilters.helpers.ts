import type { ResultsFilterCard } from "@stylistic/core";
import type { ResultsPanelCardState } from "../ResultsPanelStore";
import type { ResultsPanelFilterState } from "./ResultsPanelFilters.types";

/**
 * Returns the decision-state bucket that a card contributes to, or null while it
 * is still being confirmed in Word. Cards in the "Por revisar" group are pending.
 */
function getResultsPanelCardBucket(card: ResultsPanelCardState): ResultsPanelFilterState {
  if (card.isFailed) {
    return "failed";
  }
  if (card.isResolving) {
    return null;
  }
  if (card.cardGroup === "processed") {
    if (card.state === "accepted") return "accepted";
    if (card.state === "rejected") return "rejected";
    return "failed";
  }
  return card.cardGroup === "active" ? "pending" : null;
}

/** Maps one results-panel card to the category and decision state the filters read. */
export function toResultsFilterCard(card: ResultsPanelCardState): ResultsFilterCard {
  return {
    category: card.suggestion.category,
    state: getResultsPanelCardBucket(card),
  };
}
