import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DisableTrackChangesSection } from "../DisableTrackChangesSection";

/** Renders the Track Changes call to action with the given flags. */
function render(flags: { isLoading: boolean; isVisible: boolean }): string {
  return renderToStaticMarkup(
    React.createElement(DisableTrackChangesSection, { ...flags, onDisableTrackChanges: vi.fn() })
  );
}

describe("DisableTrackChangesSection", () => {
  it("renders nothing while hidden", () => {
    expect(render({ isLoading: false, isVisible: false })).not.toContain(
      "disable-track-changes-button"
    );
  });

  it("offers to turn Track Changes off once visible", () => {
    const markup = render({ isLoading: false, isVisible: true });

    expect(markup).toContain('data-testid="disable-track-changes-button"');
    expect(markup).toContain("Desactivar control de cambios");
  });

  it("shows the loading label while it runs", () => {
    expect(render({ isLoading: true, isVisible: true })).toContain("Desactivando...");
  });
});
