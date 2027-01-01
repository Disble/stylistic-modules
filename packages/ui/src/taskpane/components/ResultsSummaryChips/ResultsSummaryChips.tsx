import * as React from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeftRegular,
  ChevronRightRegular,
  DismissRegular,
  FilterFilled,
  FilterRegular,
} from "@fluentui/react-icons";
import { KNOWN_CATEGORIES, countSelectedResultsFilters } from "@stylistic/core";
import {
  ACTIVE_FILTERS_LABEL,
  CHIP_LABELS,
  CLEAR_FILTERS_LABEL,
  DEFAULT_FILTER_CHIP_LABEL,
  FILTER_GROUP_LABELS,
  FILTER_PANEL_ARIA_LABEL,
  FILTERS_BUTTON_LABEL,
  NEXT_FILTERS_LABEL,
  PREVIOUS_FILTERS_LABEL,
} from "@stylistic/design";
import { ResultsFilterGroup } from "../ResultsFilterGroup";
import {
  buildSelectedFilterChips,
  removeSelectedFilterChip,
  resolveChipClassName,
  resolveRailFadeClassName,
  resolveTriggerClassName,
  selectFilterGroupOption,
} from "./ResultsSummaryChips.helpers";
import {
  FILTER_ALL_VALUE,
  FILTER_CATEGORY_GROUP_ID,
  FILTER_PANEL_ID,
  FILTER_STATE_GROUP_ID,
  FILTER_STATE_OPTIONS,
} from "./ResultsSummaryChips.constants";
import { useFilterFocus, useFilterRail, useResultsSummaryChips } from "./ResultsSummaryChips.hooks";
import type { ResultsSummaryChipsProps, SelectedFilterChip } from "./ResultsSummaryChips.types";

/** Renders the two-row filter area and its inline open panel. */
export function ResultsSummaryChips({
  selection,
  counts,
  isPanelOpen,
  onSelectionChange,
  onClearSelection,
  onTogglePanel,
  summaryText,
}: ResultsSummaryChipsProps): React.JSX.Element {
  const classes = useResultsSummaryChips();
  const focus = useFilterFocus();
  const { rail, rowRef, viewportRef, onRailPrevious, onRailNext } = useFilterRail(
    isPanelOpen,
    selection
  );
  const selectedChips = buildSelectedFilterChips(selection);
  const selectedCount = countSelectedResultsFilters(selection);
  const groupClasses = {
    group: classes.group,
    groupSpaced: classes.groupSpaced,
    groupLabel: classes.groupLabel,
    chipCloud: classes.chipCloud,
    chip: classes.chip,
    chipActive: resolveChipClassName(classes, true),
    chipLabel: classes.chipLabel,
    chipCount: classes.chipCount,
  };
  const categoryOptions = [
    {
      value: FILTER_ALL_VALUE,
      label: CHIP_LABELS.all,
      count: counts.categoriesAll,
      active: selection.categories.length === 0,
      testId: "results-filter-option-categories-all",
    },
    ...KNOWN_CATEGORIES.map((category) => ({
      value: category.key,
      label: category.label,
      count: counts.categories[category.key] ?? 0,
      active: selection.categories.indexOf(category.key) >= 0,
      testId: `results-filter-option-categories-${category.key}`,
    })),
  ];
  const stateOptions = [
    {
      value: FILTER_ALL_VALUE,
      label: CHIP_LABELS.all,
      count: counts.statesAll,
      active: selection.states.length === 0,
      testId: "results-filter-option-states-all",
    },
    ...FILTER_STATE_OPTIONS.map((option) => ({
      value: option.state,
      label: option.label,
      count: counts.states[option.state],
      active: selection.states.indexOf(option.state) >= 0,
      testId: `results-filter-option-states-${option.state}`,
    })),
  ];

  const handleRemoveChip = (chip: SelectedFilterChip, index: number): void => {
    focus.requestFocusAfterRemoval(index, selectedChips.length - 1);
    onSelectionChange(removeSelectedFilterChip(selection, chip));
  };

  return (
    <section
      aria-label={summaryText || "Filtrar sugerencias"}
      className={classes.root}
      data-testid="results-summary-chips"
    >
      <div className={classes.topRow}>
        <Button
          appearance="subtle"
          aria-controls={FILTER_PANEL_ID}
          aria-expanded={isPanelOpen}
          className={resolveTriggerClassName(classes, isPanelOpen)}
          data-testid="results-filters-trigger"
          onClick={onTogglePanel}
          ref={focus.triggerRef}
          type="button"
        >
          <span className={classes.triggerIcon}>
            {isPanelOpen ? <FilterFilled aria-hidden="true" /> : <FilterRegular aria-hidden="true" />}
          </span>
          <span className={classes.triggerText}>
            <span className={classes.triggerLabel}>{FILTERS_BUTTON_LABEL}</span>
            {selectedCount > 0 ? (
              <span className={classes.triggerBadge}>{` (${selectedCount})`}</span>
            ) : null}
          </span>
        </Button>
      </div>

      {isPanelOpen ? (
        <div
          aria-label={FILTER_PANEL_ARIA_LABEL}
          className={classes.panel}
          data-testid="results-filter-panel"
          id={FILTER_PANEL_ID}
          role="region"
        >
          <ResultsFilterGroup
            classes={groupClasses}
            filterGroup="categories"
            groupId={FILTER_CATEGORY_GROUP_ID}
            label={FILTER_GROUP_LABELS.categories}
            onSelect={(value) => {
              onSelectionChange(selectFilterGroupOption(selection, "categories", value));
            }}
            options={categoryOptions}
            spaced={false}
          />
          <ResultsFilterGroup
            classes={groupClasses}
            filterGroup="states"
            groupId={FILTER_STATE_GROUP_ID}
            label={FILTER_GROUP_LABELS.states}
            onSelect={(value) => {
              onSelectionChange(selectFilterGroupOption(selection, "states", value));
            }}
            options={stateOptions}
            spaced
          />

          <div className={classes.panelFoot}>
            <Button
              appearance="subtle"
              data-testid="results-filters-clear"
              disabled={selectedCount === 0}
              onClick={onClearSelection}
              size="small"
              type="button"
            >
              {CLEAR_FILTERS_LABEL}
            </Button>
          </div>
        </div>
      ) : (
        <div
          aria-label={ACTIVE_FILTERS_LABEL}
          className={classes.selectedRow}
          data-testid="results-filter-selected-row"
          ref={rowRef}
        >
          {rail.hasScroll ? (
            <Button
              appearance="subtle"
              aria-label={PREVIOUS_FILTERS_LABEL}
              data-testid="results-filter-rail-prev"
              disabled={!rail.canLeft}
              icon={<ChevronLeftRegular aria-hidden="true" />}
              onClick={onRailPrevious}
              size="small"
              type="button"
            />
          ) : null}
          <div className={classes.railWrap} data-testid="results-filter-rail-wrap">
            <div
              aria-label={ACTIVE_FILTERS_LABEL}
              className={classes.railViewport}
              data-testid="results-filter-rail-viewport"
              ref={viewportRef}
              role="group"
            >
              <div className={classes.railTrack} data-testid="results-filter-rail-track">
                {selectedChips.length === 0 ? (
                  <span
                    aria-label={DEFAULT_FILTER_CHIP_LABEL}
                    className={resolveChipClassName(classes, true, true)}
                    data-testid="results-filter-default"
                  >
                    <span className={classes.chipLabel}>{CHIP_LABELS.all}</span>
                  </span>
                ) : (
                  selectedChips.map((chip, index) => (
                    <button
                      aria-label={chip.ariaLabel}
                      className={resolveChipClassName(classes, true)}
                      data-filter-group={chip.group}
                      data-filter-value={chip.value}
                      data-testid={`results-remove-filter-${chip.group}-${chip.value}`}
                      key={`${chip.group}:${chip.value}`}
                      onClick={() => {
                        handleRemoveChip(chip, index);
                      }}
                      ref={focus.chipRef(index)}
                      type="button"
                    >
                      <span className={classes.chipLabel}>{chip.label}</span>
                      <DismissRegular aria-hidden="true" className={classes.chipRemoveIcon} />
                    </button>
                  ))
                )}
              </div>
            </div>
            {rail.canLeft ? (
              <span
                aria-hidden="true"
                className={resolveRailFadeClassName(classes, "left")}
                data-testid="results-filter-fade-left"
              />
            ) : null}
            {rail.canRight ? (
              <span
                aria-hidden="true"
                className={resolveRailFadeClassName(classes, "right")}
                data-testid="results-filter-fade-right"
              />
            ) : null}
          </div>
          {rail.hasScroll ? (
            <Button
              appearance="subtle"
              aria-label={NEXT_FILTERS_LABEL}
              data-testid="results-filter-rail-next"
              disabled={!rail.canRight}
              icon={<ChevronRightRegular aria-hidden="true" />}
              onClick={onRailNext}
              size="small"
              type="button"
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
