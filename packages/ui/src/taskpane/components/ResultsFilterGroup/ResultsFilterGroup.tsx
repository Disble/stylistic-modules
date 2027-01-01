import * as React from "react";
import type { ResultsFilterGroupProps } from "./ResultsFilterGroup.types";

/** Renders one labelled group of filter options with its counts. */
export function ResultsFilterGroup({
  filterGroup,
  groupId,
  label,
  spaced,
  options,
  onSelect,
  classes,
}: ResultsFilterGroupProps): React.JSX.Element {
  const groupClassName = spaced ? `${classes.group} ${classes.groupSpaced}` : classes.group;

  return (
    <div className={groupClassName}>
      <h3 className={classes.groupLabel} id={groupId}>
        {label}
      </h3>
      <div aria-labelledby={groupId} className={classes.chipCloud} role="group">
        {options.map((option) => (
          <button
            aria-pressed={option.active}
            className={option.active ? classes.chipActive : classes.chip}
            data-filter-group={filterGroup}
            data-filter-value={option.value}
            data-testid={option.testId}
            key={option.value}
            onClick={() => {
              onSelect(option.value);
            }}
            type="button"
          >
            <span className={classes.chipLabel}>{option.label}</span>
            <span className={classes.chipCount}>{option.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
