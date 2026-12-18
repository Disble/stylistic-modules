import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Doubles of the React root and of the taskpane handlers the shell wires into the App. */
const doubles = vi.hoisted(() => ({
  createRoot: vi.fn(),
  render: vi.fn(),
  bootstrapTaskpane: vi.fn(),
}));

vi.mock("react-dom/client", () => ({ createRoot: doubles.createRoot }));
vi.mock("../taskpane", () => ({
  bootstrapTaskpane: doubles.bootstrapTaskpane,
  handleAnalyze: vi.fn(),
  handleCancelAnalysis: vi.fn(),
  handleCleanup: vi.fn(),
  handleClearReviewMemory: vi.fn(),
  handleDisableTrackChanges: vi.fn(),
  handleLoadPreferences: vi.fn(),
  handleReviewMemoryHasPending: vi.fn(),
  handleRetryAnalysisQuery: vi.fn(),
  handleSavePreferences: vi.fn(),
}));

import { WordActionSections } from "../components/WordActionSections";
import { WordCommentsSection } from "../components/WordCommentsSection";
import { paneTheme } from "@stylistic/ui";
import { renderTaskpaneShell } from "../main.helpers";

/** Installs an Office double and returns a trigger for the callback the shell registers with onReady. */
function installOffice(hostType?: { Word: string }, officeTheme?: { isDarkTheme: boolean }) {
  const onReady = vi.fn();
  (globalThis as { Office?: unknown }).Office = {
    onReady,
    HostType: hostType,
    context: { officeTheme },
  };
  return (info: { host: string }) => onReady.mock.calls[0][0](info);
}

describe("renderTaskpaneShell", () => {
  beforeEach(() => {
    doubles.createRoot.mockReset().mockReturnValue({ render: doubles.render });
    doubles.render.mockReset();
    (globalThis as { document?: unknown }).document = {
      getElementById: vi.fn().mockReturnValue({}),
      body: { style: {} },
    };
  });

  afterEach(() => {
    delete (globalThis as { Office?: unknown }).Office;
    delete (globalThis as { document?: unknown }).document;
  });

  it("does nothing outside Office", () => {
    renderTaskpaneShell();

    expect(doubles.createRoot).not.toHaveBeenCalled();
  });

  it("renders nothing when the container is missing, even for Word", () => {
    (globalThis as { document?: unknown }).document = {
      getElementById: vi.fn().mockReturnValue(null),
    };
    const onReady = installOffice();
    renderTaskpaneShell();

    onReady({ host: "Word" });

    expect(doubles.createRoot).not.toHaveBeenCalled();
    expect(doubles.render).not.toHaveBeenCalled();
  });

  it("renders the App with the taskpane handlers for the host Office reports as Word", () => {
    const onReady = installOffice({ Word: "Word" });
    renderTaskpaneShell();

    onReady({ host: "Excel" });
    expect(doubles.render).not.toHaveBeenCalled();

    onReady({ host: "Word" });
    expect(doubles.render).toHaveBeenCalledOnce();
  });

  it("hands the App the Word-only action sections and the Word comments switch", () => {
    const onReady = installOffice({ Word: "Word" });
    renderTaskpaneShell();
    onReady({ host: "Word" });

    const provider = doubles.render.mock.calls[0][0] as React.ReactElement<{
      children: React.ReactElement<{
        hostSections: React.ReactElement;
        renderWordCommentsSection: (props: {
          checked: boolean;
          isDisabled: boolean;
          onChange: () => void;
        }) => React.ReactElement;
      }>;
    }>;
    const { hostSections, renderWordCommentsSection } = provider.props.children.props;
    const switchProps = { checked: true, isDisabled: false, onChange: vi.fn() };

    expect(hostSections.type).toBe(WordActionSections);
    expect(hostSections.props).toEqual({
      onCleanup: expect.any(Function),
      onDisableTrackChanges: expect.any(Function),
    });
    const switchElement = renderWordCommentsSection(switchProps);
    expect(switchElement.type).toBe(WordCommentsSection);
    expect(switchElement.props).toEqual(switchProps);
  });

  it("draws the pane dark when Office's theme is dark, and light otherwise", () => {
    const themeOf = (officeTheme?: { isDarkTheme: boolean }) => {
      doubles.render.mockReset();
      const onReady = installOffice({ Word: "Word" }, officeTheme);
      renderTaskpaneShell();
      onReady({ host: "Word" });
      const provider = doubles.render.mock.calls[0][0] as React.ReactElement<{ theme: unknown }>;
      const body = (
        globalThis as unknown as { document: { body: { style: { backgroundColor?: string } } } }
      ).document.body;
      return { theme: provider.props.theme, background: body.style.backgroundColor };
    };

    expect(themeOf({ isDarkTheme: true })).toEqual({
      theme: paneTheme(true).fluent,
      background: paneTheme(true).background,
    });
    expect(themeOf({ isDarkTheme: false })).toEqual({
      theme: paneTheme(false).fluent,
      background: paneTheme(false).background,
    });
    expect(themeOf(undefined)).toEqual({
      theme: paneTheme(false).fluent,
      background: paneTheme(false).background,
    });
  });

  it("recognizes Word through the host type constant when Office provides one", () => {
    const onReady = installOffice({ Word: "WordHost" });
    renderTaskpaneShell();

    onReady({ host: "Word" });
    expect(doubles.render).not.toHaveBeenCalled();

    onReady({ host: "WordHost" });
    expect(doubles.render).toHaveBeenCalledOnce();
  });
});
