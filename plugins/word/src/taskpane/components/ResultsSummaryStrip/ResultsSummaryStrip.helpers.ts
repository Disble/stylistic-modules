import { buildResultsStripCopy as buildStripCopy } from "@stylistic/design";
import type { ProfileStatus } from "../../../domain/analysis/Analysis.types";
import type { ResultsStripCopy } from "./ResultsSummaryStrip.types";

/**
 * Writes the two lines of the summary strip: how many changes were marked, and
 * how the style profile stands. A hub that did not report the profile, or
 * failed to update it, gets no sentence about it.
 */
export function buildResultsStripCopy(
  markedCount: number,
  profile: ProfileStatus | undefined
): ResultsStripCopy {
  return buildStripCopy(markedCount, profile);
}
