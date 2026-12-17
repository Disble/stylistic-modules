import { CHIP_ARIA_PREFIXES, CHIP_LABELS } from "@stylistic/design";
import type { ResultsSummaryChipSpec } from "./ResultsSummaryChips.types";

/** Chips in display order. "all" is always shown; the others only when their bucket is not empty. */
export const RESULTS_SUMMARY_CHIP_SPECS: readonly ResultsSummaryChipSpec[] = [
  {
    filter: "all",
    label: CHIP_LABELS.all,
    tone: "neutral",
    ariaPrefix: CHIP_ARIA_PREFIXES.all,
  },
  {
    filter: "high",
    label: CHIP_LABELS.high,
    tone: "danger",
    ariaPrefix: CHIP_ARIA_PREFIXES.high,
  },
  {
    filter: "medium",
    label: CHIP_LABELS.medium,
    tone: "warning",
    ariaPrefix: CHIP_ARIA_PREFIXES.medium,
  },
  {
    filter: "low",
    label: CHIP_LABELS.low,
    tone: "brand",
    ariaPrefix: CHIP_ARIA_PREFIXES.low,
  },
  {
    filter: "accepted",
    label: CHIP_LABELS.accepted,
    tone: "success",
    ariaPrefix: CHIP_ARIA_PREFIXES.accepted,
  },
  {
    filter: "rejected",
    label: CHIP_LABELS.rejected,
    tone: "neutral",
    ariaPrefix: CHIP_ARIA_PREFIXES.rejected,
  },
  {
    filter: "failed",
    label: CHIP_LABELS.failed,
    tone: "warning",
    ariaPrefix: CHIP_ARIA_PREFIXES.failed,
  },
];
