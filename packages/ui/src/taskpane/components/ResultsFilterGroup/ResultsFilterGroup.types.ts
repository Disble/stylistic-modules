import type { ResultsFilterGroup as ResultsFilterGroupName } from "@stylistic/core";

/** One chip option of an open filter group: «Todas» first, then the choices. */
type ResultsFilterGroupOption = Readonly<{
  value: string;
  label: string;
  count: number;
  active: boolean;
  testId: string;
}>;

/** Griffel classes the group wires to its parts. */
type ResultsFilterGroupClasses = Readonly<{
  group: string;
  groupSpaced: string;
  groupLabel: string;
  chipCloud: string;
  chip: string;
  chipActive: string;
  chipLabel: string;
  chipCount: string;
}>;

/** Props of one labelled chip cloud in the open filter panel. */
export type ResultsFilterGroupProps = Readonly<{
  filterGroup: ResultsFilterGroupName;
  groupId: string;
  label: string;
  spaced: boolean;
  options: readonly ResultsFilterGroupOption[];
  onSelect: (value: string) => void;
  classes: ResultsFilterGroupClasses;
}>;
