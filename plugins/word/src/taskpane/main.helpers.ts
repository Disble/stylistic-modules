import * as React from "react";
import { FluentProvider } from "@fluentui/react-components";
import { createRoot } from "react-dom/client";
import {
  App,
  dismissResultsPanelStrip,
  dismissResultsPanelToast,
  paneTheme,
  stopInquiryPolling,
} from "@stylistic/ui";
import { WordActionSections } from "./components/WordActionSections";
import { WordCommentsSection } from "./components/WordCommentsSection";
import { registerWordTaskQueue } from "./ResolutionQueueStore";
import {
  bootstrapTaskpane,
  handleAnalyze,
  handleCancelAnalysis,
  handleCleanup,
  handleClearReviewMemory,
  handleDisableTrackChanges,
  handleLoadPreferences,
  handleReviewMemoryHasPending,
  handleRetryAnalysisQuery,
  handleSavePreferences,
} from "./taskpane";

/**
 * React bootstrap for the Stylistic taskpane.
 * Follows the Office React template bootstrap pattern and lets the mounted React shell
 * trigger taskpane DOM binding once its anchor elements exist.
 */
export function renderTaskpaneShell(): void {
  registerWordTaskQueue();
  const stop = (): void => {
    stopInquiryPolling();
    dismissResultsPanelToast();
    dismissResultsPanelStrip();
  };
  const host = (typeof window !== "undefined" ? window : undefined) as
    (Window & { addEventListener?: unknown }) | undefined;
  if (host && typeof host.addEventListener === "function") {
    host.addEventListener("pagehide", stop);
    host.addEventListener("beforeunload", stop);
    host.addEventListener("unload", stop);
  }
  const office = globalThis.Office;
  const rootElement = document.getElementById("container");

  if (!office?.onReady) {
    return;
  }

  const root = rootElement ? createRoot(rootElement) : undefined;

  office.onReady((info) => {
    const wordHost = office.HostType?.Word ?? "Word";
    if (info.host !== wordHost) {
      return;
    }

    if (!root) {
      return;
    }

    // The pane follows the Office theme the author picked (File > Account > Office Theme) when it opens.
    const { fluent, background } = paneTheme(office.context?.officeTheme?.isDarkTheme === true);
    document.body.style.backgroundColor = background;
    root.render(
      React.createElement(
        FluentProvider,
        { theme: fluent },
        React.createElement(App, {
          onAnalyze: handleAnalyze,
          onRetryAnalysis: handleAnalyze,
          onCancelAnalysis: handleCancelAnalysis,
          onRetryAnalysisQuery: handleRetryAnalysisQuery,
          hostSections: React.createElement(WordActionSections, {
            onCleanup: handleCleanup,
            onDisableTrackChanges: handleDisableTrackChanges,
          }),
          renderWordCommentsSection: (props) => React.createElement(WordCommentsSection, props),
          loadPreferences: handleLoadPreferences,
          savePreferences: handleSavePreferences,
          onHasPendingReviewMemory: handleReviewMemoryHasPending,
          onClearReviewMemory: handleClearReviewMemory,
          onMount: () => bootstrapTaskpane(),
        })
      )
    );
  });
}
