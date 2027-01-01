import type {
  ResultsFilterCounts,
  ResultsFilterGroup,
  ResultsFilterSelection,
} from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Props of the suggestion-list filter area. */
export type ResultsSummaryChipsProps = Readonly<{
  selection: ResultsFilterSelection;
  counts: ResultsFilterCounts;
  isPanelOpen: boolean;
  onSelectionChange: (selection: ResultsFilterSelection) => void;
  onClearSelection: () => void;
  onTogglePanel: () => void;
  summaryText: string;
}>;

/** Griffel class slots consumed by the filter area. */
export type ResultsSummaryChipsClasses = ClassSlots<
  | "root"
  | "topRow"
  | "trigger"
  | "triggerExpanded"
  | "triggerIcon"
  | "triggerText"
  | "triggerLabel"
  | "triggerBadge"
  | "selectedRow"
  | "railWrap"
  | "railViewport"
  | "railTrack"
  | "railFade"
  | "railFadeLeft"
  | "railFadeRight"
  | "chip"
  | "chipActive"
  | "chipDefault"
  | "chipLabel"
  | "chipCount"
  | "chipRemoveIcon"
  | "panel"
  | "group"
  | "groupSpaced"
  | "groupLabel"
  | "chipCloud"
  | "panelFoot"
>;

/** One removable chip in the closed active-filter row. */
export type SelectedFilterChip = Readonly<{
  group: ResultsFilterGroup;
  value: string;
  label: string;
  ariaLabel: string;
}>;

/** Derived state of the horizontal active-filter rail. */
export type FilterRailState = Readonly<{
  hasScroll: boolean;
  canLeft: boolean;
  canRight: boolean;
}>;

/** DOM nodes the rail measures while the closed row is mounted. */
export type FilterRailElements = {
  row: HTMLElement | null;
  viewport: HTMLElement | null;
};
