/** Callbacks the Word composition root hands to the Word-only action sections. */
export type WordActionSectionsProps = Readonly<{
  onCleanup: () => Promise<void> | void;
  onDisableTrackChanges: () => Promise<void> | void;
}>;

/** Shell flags that decide how the Word-only action sections look. */
export type WordActionSectionsState = Readonly<{
  isCleanupLoading: boolean;
  cleanupVisible: boolean;
  isDisableTrackChangesLoading: boolean;
  disableTrackChangesCtaVisible: boolean;
}>;
