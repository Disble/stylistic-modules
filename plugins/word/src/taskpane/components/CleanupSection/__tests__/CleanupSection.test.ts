import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CleanupSection } from "../CleanupSection";

/** Renders the cleanup call to action with the given flags. */
function render(flags: { isLoading: boolean; isVisible: boolean }): string {
  return renderToStaticMarkup(
    React.createElement(CleanupSection, { ...flags, onCleanup: vi.fn() })
  );
}

describe("CleanupSection", () => {
  it("renders nothing while hidden", () => {
    expect(render({ isLoading: false, isVisible: false })).not.toContain("cleanup-button");
  });

  it("offers to clean up resolved comments once visible", () => {
    const markup = render({ isLoading: false, isVisible: true });

    expect(markup).toContain('data-testid="cleanup-button"');
    expect(markup).toContain("Limpiar comentarios resueltos");
  });

  it("shows the loading label while it runs", () => {
    expect(render({ isLoading: true, isVisible: true })).toContain("Limpiando...");
  });
});
