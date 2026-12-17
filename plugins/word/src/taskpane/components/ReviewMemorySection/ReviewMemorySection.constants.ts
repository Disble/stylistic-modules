import type { ReviewMemorySectionState } from "./ReviewMemorySection.types";

/** Label of the button while the pending-suggestions check is running. */
export const REVIEW_MEMORY_CHECKING_LABEL = "Comprobando...";

/** State the section starts from, and returns to after cancelling. */
export const REVIEW_MEMORY_INITIAL_STATE: ReviewMemorySectionState = {
  step: "idle",
  hasPending: false,
  outcome: "none",
};
