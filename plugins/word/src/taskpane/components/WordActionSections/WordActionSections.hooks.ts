import { useTaskpaneShellStore } from "@stylistic/ui";
import type { WordActionSectionsState } from "./WordActionSections.types";

/** Reads the shell flags the Word-only action sections render from, one primitive at a time. */
export function useWordActionSections(): WordActionSectionsState {
  return {
    isCleanupLoading: useTaskpaneShellStore((state) => state.isCleanupLoading),
    cleanupVisible: useTaskpaneShellStore((state) => state.cleanupVisible),
    isDisableTrackChangesLoading: useTaskpaneShellStore(
      (state) => state.isDisableTrackChangesLoading
    ),
    disableTrackChangesCtaVisible: useTaskpaneShellStore(
      (state) => state.disableTrackChangesCtaVisible
    ),
  };
}
