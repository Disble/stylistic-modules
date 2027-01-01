import { FILTER_STATE_LABELS } from "@stylistic/design";
import { RESULTS_FILTER_STATES } from "@stylistic/core";
import type { ResultsFilterState } from "@stylistic/core";
import type { FilterRailState } from "./ResultsSummaryChips.types";

/** Id of the open filter panel that the Filtros button controls. */
export const FILTER_PANEL_ID = "results-filter-panel";

/** Id of the Categoría group label inside the open panel. */
export const FILTER_CATEGORY_GROUP_ID = "results-filter-categories-label";

/** Id of the Estado group label inside the open panel. */
export const FILTER_STATE_GROUP_ID = "results-filter-states-label";

/** Marker for focusing the Filtros button after removing the last active filter. */
export const FILTER_FOCUS_TRIGGER = -1;

/** Option value of the «Todas» chip that clears one group. */
export const FILTER_ALL_VALUE = "all";

/** Rail state when the selected chips fit or the row is not rendered. */
export const FILTER_RAIL_NO_SCROLL: FilterRailState = {
  hasScroll: false,
  canLeft: false,
  canRight: false,
};

/** The state filter chips in their display order, with their labels. */
export const FILTER_STATE_OPTIONS: ReadonlyArray<
  Readonly<{ state: ResultsFilterState; label: string }>
> = [
  { state: RESULTS_FILTER_STATES[0] as ResultsFilterState, label: FILTER_STATE_LABELS.accepted },
  { state: RESULTS_FILTER_STATES[1] as ResultsFilterState, label: FILTER_STATE_LABELS.rejected },
  { state: RESULTS_FILTER_STATES[2] as ResultsFilterState, label: FILTER_STATE_LABELS.failed },
];
