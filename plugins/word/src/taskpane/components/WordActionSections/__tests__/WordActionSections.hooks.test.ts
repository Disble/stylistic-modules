import { describe, expect, it, vi } from "vitest";

/** Shell state the mocked store hands to every selector. */
const shell = vi.hoisted(() => ({
  state: {
    isCleanupLoading: true,
    cleanupVisible: false,
    isDisableTrackChangesLoading: false,
    disableTrackChangesCtaVisible: true,
  },
}));

vi.mock("@stylistic/ui", () => ({
  useTaskpaneShellStore: (selector: (state: typeof shell.state) => unknown) =>
    selector(shell.state),
}));

import { useWordActionSections } from "../WordActionSections.hooks";

describe("useWordActionSections", () => {
  it("reads the four shell flags the Word-only sections render from", () => {
    expect(useWordActionSections()).toEqual(shell.state);
  });
});
