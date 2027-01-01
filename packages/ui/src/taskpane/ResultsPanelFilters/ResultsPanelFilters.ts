import { countResultsFilters, matchesResultsFilter } from "@stylistic/core";
import type { ResultsFilterCounts, ResultsFilterSelection } from "@stylistic/core";
import type { ResultsPanelCardState, ResultsPanelState } from "../ResultsPanelStore";
import { toResultsFilterCard } from "./ResultsPanelFilters.helpers";

/** Counts every category and state under the current filter selection. */
export function computeResultsPanelFilterCounts(
  cards: readonly ResultsPanelCardState[],
  selection: ResultsFilterSelection
): ResultsFilterCounts {
  const filterCards = cards.map(toResultsFilterCard);
  return countResultsFilters(filterCards, selection);
}

/** Returns the cards visible under the chosen categories and states. */
export function selectResultsPanelVisibleCards(
  cards: readonly ResultsPanelCardState[],
  selection: ResultsFilterSelection
): readonly ResultsPanelCardState[] {
  if (selection.categories.length === 0 && selection.states.length === 0) {
    return cards;
  }
  return cards.filter((card) => matchesResultsFilter(toResultsFilterCard(card), selection));
}

/**
 * Whether the author has nothing left to review: the panel shows cards and none
 * is under "Por revisar" (or still being confirmed in Word). Not-applied cards
 * that were not discarded do not count, since nothing can be done with them.
 */
export function selectIsReviewFinished(
  state: Pick<ResultsPanelState, "cards" | "visible">
): boolean {
  return (
    state.visible &&
    state.cards.length > 0 &&
    state.cards.every((card) => card.cardGroup !== "active" && !card.isResolving)
  );
}

/** Whether any card is already processed or not applied, so a new analysis would drop it. */
export function selectHasSettledCards(cards: readonly ResultsPanelCardState[]): boolean {
  return cards.some((card) => card.cardGroup !== "active");
}
