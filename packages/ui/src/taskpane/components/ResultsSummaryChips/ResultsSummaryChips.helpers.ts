import { mergeClasses } from "@fluentui/react-components";
import {
  KNOWN_CATEGORIES,
  clearResultsFilterGroup,
  toggleResultsFilterCategory,
  toggleResultsFilterState,
} from "@stylistic/core";
import type {
  ResultsFilterGroup,
  ResultsFilterSelection,
  ResultsFilterState,
} from "@stylistic/core";
import { REMOVE_FILTER_PREFIX } from "@stylistic/design";
import {
  FILTER_ALL_VALUE,
  FILTER_FOCUS_TRIGGER,
  FILTER_STATE_OPTIONS,
} from "./ResultsSummaryChips.constants";
import type { ResultsSummaryChipsClasses, SelectedFilterChip } from "./ResultsSummaryChips.types";

/** Builds the removable chips of the closed row in category-then-state order. */
export function buildSelectedFilterChips(
  selection: ResultsFilterSelection
): readonly SelectedFilterChip[] {
  const chips: SelectedFilterChip[] = [];
  const selectedCategories = new Set(selection.categories);
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    const known = KNOWN_CATEGORIES[index] as { key: string; label: string };
    if (selectedCategories.has(known.key)) {
      chips.push({
        group: "categories",
        value: known.key,
        label: known.label,
        ariaLabel: REMOVE_FILTER_PREFIX + known.label,
      });
    }
  }
  const selectedStates = new Set(selection.states);
  for (let index = 0; index < FILTER_STATE_OPTIONS.length; index++) {
    const option = FILTER_STATE_OPTIONS[index] as {
      state: ResultsFilterState;
      label: string;
    };
    if (selectedStates.has(option.state)) {
      chips.push({
        group: "states",
        value: option.state,
        label: option.label,
        ariaLabel: REMOVE_FILTER_PREFIX + option.label,
      });
    }
  }
  return chips;
}

/** Applies one chosen group option: «Todas» clears the group, any other toggles it. */
export function selectFilterGroupOption(
  selection: ResultsFilterSelection,
  group: ResultsFilterGroup,
  value: string
): ResultsFilterSelection {
  if (value === FILTER_ALL_VALUE) return clearResultsFilterGroup(selection, group);
  if (group === "categories") return toggleResultsFilterCategory(selection, value);
  return toggleResultsFilterState(selection, value as ResultsFilterState);
}

/** Removes one already-chosen chip from the selection. */
export function removeSelectedFilterChip(
  selection: ResultsFilterSelection,
  chip: SelectedFilterChip
): ResultsFilterSelection {
  return chip.group === "categories"
    ? toggleResultsFilterCategory(selection, chip.value)
    : toggleResultsFilterState(selection, chip.value as ResultsFilterState);
}

/** Tells which chip receives focus after removing one: next, else previous, else the button. */
export function resolveFilterFocusTarget(removedIndex: number, remainingCount: number): number {
  if (remainingCount <= 0) return FILTER_FOCUS_TRIGGER;
  return removedIndex < remainingCount ? removedIndex : remainingCount - 1;
}

/** Merges the chip classes for the active or inactive state. */
export function resolveChipClassName(
  classes: ResultsSummaryChipsClasses,
  isActive: boolean,
  isDefault = false
): string {
  if (!isActive) return classes.chip;
  return isDefault
    ? mergeClasses(classes.chip, classes.chipActive, classes.chipDefault)
    : mergeClasses(classes.chip, classes.chipActive);
}

/** Merges the trigger classes, adding the expanded state when the panel is open. */
export function resolveTriggerClassName(
  classes: ResultsSummaryChipsClasses,
  isExpanded: boolean
): string {
  return isExpanded ? mergeClasses(classes.trigger, classes.triggerExpanded) : classes.trigger;
}

/** Merges the shared fade class with its left or right side. */
export function resolveRailFadeClassName(
  classes: ResultsSummaryChipsClasses,
  side: "left" | "right"
): string {
  return side === "left"
    ? mergeClasses(classes.railFade, classes.railFadeLeft)
    : mergeClasses(classes.railFade, classes.railFadeRight);
}
