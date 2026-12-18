import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTaskpaneAsyncAnalysisSession } from "../../TaskpaneAsyncAnalysisSession";
import {
  beginTaskpaneAnalysisWaiting,
  clearTaskpaneAnalysisError,
  clearTaskpaneProgress,
  getTaskpaneShellState,
  hideTaskpaneProgress,
  recordTaskpaneAnalysisView,
  recordTaskpaneDocumentTitle,
  recordTaskpaneSuggestionMarking,
  recordTaskpaneWaitingPhase,
  resetTaskpaneShellState,
  setTaskpaneAnalyzeLoading,
  setTaskpaneCleanupLoading,
  setTaskpaneCleanupVisible,
  setTaskpaneDisableTrackChangesCtaVisible,
  setTaskpaneDisableTrackChangesLoading,
  setTaskpaneInsertWordComments,
  setTaskpaneReportApplyFailures,
  setTaskpaneRestoringReview,
  setTaskpaneReviewClosed,
  setTaskpaneSelectedGenero,
  showTaskpaneAnalysisError,
  showTaskpaneStatus,
  syncTaskpaneAsyncAnalysisProgressSession,
  updateTaskpaneProgress,
} from "../TaskpaneShellStore";
import { makeSuggestion } from "../../__tests__/TaskpaneTestHelper";
import { HIDE_PROGRESS_DELAY_MS, STATUS_DISPLAY_MS } from "../TaskpaneShellStore.constants";

describe("TaskpaneShellStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetTaskpaneShellState();
    clearTaskpaneAsyncAnalysisSession();
  });

  afterEach(() => {
    resetTaskpaneShellState();
    vi.useRealTimers();
  });

  it("opens on the saved review being read, with reporting and Word comments on", () => {
    expect(getTaskpaneShellState()).toMatchObject({
      isRestoringReview: true,
      reportApplyFailures: true,
      insertWordComments: true,
      isReviewClosed: false,
    });
  });

  it("sets each shell flag on its own", () => {
    setTaskpaneAnalyzeLoading(true);
    setTaskpaneSelectedGenero("general");
    setTaskpaneReportApplyFailures(false);
    setTaskpaneInsertWordComments(false);
    setTaskpaneRestoringReview(false);
    setTaskpaneReviewClosed(true);
    setTaskpaneCleanupVisible(true);
    setTaskpaneCleanupLoading(true);
    setTaskpaneDisableTrackChangesCtaVisible(true);
    setTaskpaneDisableTrackChangesLoading(true);

    expect(getTaskpaneShellState()).toMatchObject({
      isAnalyzeLoading: true,
      selectedGenero: "general",
      reportApplyFailures: false,
      insertWordComments: false,
      isRestoringReview: false,
      isReviewClosed: true,
      cleanupVisible: true,
      isCleanupLoading: true,
      disableTrackChangesCtaVisible: true,
      isDisableTrackChangesLoading: true,
    });
  });

  it("shows an analysis error until it is cleared, keeping its message", () => {
    showTaskpaneAnalysisError("Sin conexión.", "retry-query");
    expect(getTaskpaneShellState().analysisError).toEqual({
      message: "Sin conexión.",
      retryKind: "retry-query",
      visible: true,
    });

    clearTaskpaneAnalysisError();
    expect(getTaskpaneShellState().analysisError).toMatchObject({
      message: "Sin conexión.",
      visible: false,
    });
  });

  it("shows a status message and hides it after the display time", () => {
    showTaskpaneStatus("Listo", "success");
    expect(getTaskpaneShellState().status).toEqual({
      message: "Listo",
      type: "success",
      visible: true,
    });

    vi.advanceTimersByTime(STATUS_DISPLAY_MS);
    expect(getTaskpaneShellState().status).toMatchObject({ message: "Listo", visible: false });
  });

  it("restarts the status timer when a new message replaces the visible one", () => {
    showTaskpaneStatus("Uno", "success");
    vi.advanceTimersByTime(STATUS_DISPLAY_MS - 1);
    showTaskpaneStatus("Dos", "error");

    vi.advanceTimersByTime(STATUS_DISPLAY_MS - 1);
    expect(getTaskpaneShellState().status).toMatchObject({ message: "Dos", visible: true });
    vi.advanceTimersByTime(1);
    expect(getTaskpaneShellState().status.visible).toBe(false);
  });

  it("keeps progress visible while updated, hides it after the delay and clears it at once", () => {
    updateTaskpaneProgress("Analizando…");
    expect(getTaskpaneShellState().progress).toMatchObject({
      message: "Analizando…",
      visible: true,
    });

    hideTaskpaneProgress();
    vi.advanceTimersByTime(HIDE_PROGRESS_DELAY_MS - 1);
    expect(getTaskpaneShellState().progress.visible).toBe(true);
    vi.advanceTimersByTime(1);
    expect(getTaskpaneShellState().progress.visible).toBe(false);

    updateTaskpaneProgress("Otra vez");
    hideTaskpaneProgress();
    updateTaskpaneProgress("Sigue");
    vi.advanceTimersByTime(HIDE_PROGRESS_DELAY_MS);
    expect(getTaskpaneShellState().progress.visible).toBe(true);

    clearTaskpaneProgress();
    expect(getTaskpaneShellState().progress.visible).toBe(false);
  });

  it("rehydrates the progress with the latest async session", () => {
    updateTaskpaneProgress("Analizando…");
    const before = getTaskpaneShellState().progress;

    syncTaskpaneAsyncAnalysisProgressSession();

    expect(getTaskpaneShellState().progress).toMatchObject({
      message: before.message,
      visible: before.visible,
    });
  });

  it("moves the waiting screen along only when the pipeline starts applying", () => {
    beginTaskpaneAnalysisWaiting();
    const waiting = getTaskpaneShellState().waiting;

    recordTaskpaneWaitingPhase("reading");
    expect(getTaskpaneShellState().waiting).toBe(waiting);

    recordTaskpaneWaitingPhase("applying");
    expect(getTaskpaneShellState().waiting).not.toBe(waiting);
  });

  it("records the title, the hub's view and the suggestion being marked on the waiting screen", () => {
    beginTaskpaneAnalysisWaiting();
    const waiting = getTaskpaneShellState().waiting;

    recordTaskpaneDocumentTitle("Documento inventado");
    expect(getTaskpaneShellState().waiting).not.toBe(waiting);

    const afterTitle = getTaskpaneShellState().waiting;
    recordTaskpaneAnalysisView({ progress: null, profile: "pending" });
    expect(getTaskpaneShellState().waiting).not.toBe(afterTitle);

    const afterView = getTaskpaneShellState().waiting;
    recordTaskpaneSuggestionMarking({
      suggestion: makeSuggestion({ id: "s-1" }),
      position: 1,
      total: 2,
    });
    expect(getTaskpaneShellState().waiting).not.toBe(afterView);
  });
});
