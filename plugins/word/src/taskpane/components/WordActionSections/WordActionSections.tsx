import * as React from "react";
import { CleanupSection } from "../CleanupSection";
import { DisableTrackChangesSection } from "../DisableTrackChangesSection";
import type { WordActionSectionsProps } from "./WordActionSections.types";
import { useWordActionSections } from "./WordActionSections.hooks";

/**
 * Renders the Word-only action sections (resolved-comments cleanup and the
 * Track Changes call to action). The shared pane shows them above its status bar.
 */
export function WordActionSections({
  onCleanup,
  onDisableTrackChanges,
}: WordActionSectionsProps): React.JSX.Element {
  const state = useWordActionSections();

  return (
    <>
      <CleanupSection
        isLoading={state.isCleanupLoading}
        isVisible={state.cleanupVisible}
        onCleanup={onCleanup}
      />
      <DisableTrackChangesSection
        isLoading={state.isDisableTrackChangesLoading}
        isVisible={state.disableTrackChangesCtaVisible}
        onDisableTrackChanges={onDisableTrackChanges}
      />
    </>
  );
}
