import { ANALYSIS_ERROR_COPY } from "@stylistic/design";
import type {
  AnalysisErrorRetryPresentation,
  AnalysisErrorStateProps,
} from "./AnalysisErrorState.types";

/** Returns the retry copy associated with one error retry mode. */
export function resolveRetryPresentation(
  retryKind: AnalysisErrorStateProps["error"]["retryKind"]
): AnalysisErrorRetryPresentation {
  return retryKind === "retry-query"
    ? ANALYSIS_ERROR_COPY.retryQuery
    : ANALYSIS_ERROR_COPY.retryAnalysis;
}
