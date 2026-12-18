import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { CleanupSection } from "../../CleanupSection";
import { DisableTrackChangesSection } from "../../DisableTrackChangesSection";
import { WordActionSections } from "../WordActionSections";
import { useWordActionSections } from "../WordActionSections.hooks";

vi.mock("../WordActionSections.hooks", () => ({ useWordActionSections: vi.fn() }));

describe("WordActionSections", () => {
  it("feeds the cleanup and track-changes sections from the shell flags and the callbacks", () => {
    vi.mocked(useWordActionSections).mockReturnValue({
      isCleanupLoading: false,
      cleanupVisible: true,
      isDisableTrackChangesLoading: true,
      disableTrackChangesCtaVisible: false,
    });
    const onCleanup = vi.fn();
    const onDisableTrackChanges = vi.fn();

    const tree = WordActionSections({ onCleanup, onDisableTrackChanges });
    const [cleanup, disable] = React.Children.toArray(
      (tree as React.ReactElement<{ children: React.ReactNode }>).props.children
    ) as React.ReactElement[];

    expect(cleanup.type).toBe(CleanupSection);
    expect(cleanup.props).toMatchObject({ isLoading: false, isVisible: true, onCleanup });
    expect(disable.type).toBe(DisableTrackChangesSection);
    expect(disable.props).toMatchObject({
      isLoading: true,
      isVisible: false,
      onDisableTrackChanges,
    });
  });
});
