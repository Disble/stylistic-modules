import { beforeEach, describe, expect, it } from "vitest";
import {
  clearTaskpaneAsyncAnalysisSession,
  getTaskpaneAsyncAnalysisSessionState,
  setTaskpaneAsyncAnalysisCanceling,
  setTaskpaneAsyncAnalysisSnapshot,
  startTaskpaneAsyncAnalysisSession,
} from "../TaskpaneAsyncAnalysisSession";
import { resolveAsyncAnalysisPhase } from "../TaskpaneAsyncAnalysisSession.helpers";

describe("TaskpaneAsyncAnalysisSession", () => {
  beforeEach(() => {
    clearTaskpaneAsyncAnalysisSession();
  });

  it("derives the phase from the ids the poller reports", () => {
    expect(
      resolveAsyncAnalysisPhase({
        isSelection: false,
        activeAnalysisId: "a-1",
        retryableAnalysisId: "a-0",
      })
    ).toBe("polling");
    expect(
      resolveAsyncAnalysisPhase({
        isSelection: false,
        activeAnalysisId: null,
        retryableAnalysisId: "a-0",
      })
    ).toBe("retryable-failure");
    expect(
      resolveAsyncAnalysisPhase({
        isSelection: false,
        activeAnalysisId: null,
        retryableAnalysisId: null,
      })
    ).toBe("idle");
  });

  it("starts submitting, then follows the published snapshots", () => {
    startTaskpaneAsyncAnalysisSession();
    expect(getTaskpaneAsyncAnalysisSessionState()).toEqual({
      phase: "submitting",
      isSelection: false,
      activeAnalysisId: null,
      retryableAnalysisId: null,
    });

    setTaskpaneAsyncAnalysisSnapshot({
      isSelection: true,
      activeAnalysisId: "a-1",
      retryableAnalysisId: null,
    });
    expect(getTaskpaneAsyncAnalysisSessionState()).toEqual({
      phase: "polling",
      isSelection: true,
      activeAnalysisId: "a-1",
      retryableAnalysisId: null,
    });
  });

  it("marks canceling without losing the ids and clears back to idle", () => {
    setTaskpaneAsyncAnalysisSnapshot({
      isSelection: false,
      activeAnalysisId: "a-1",
      retryableAnalysisId: null,
    });

    setTaskpaneAsyncAnalysisCanceling();
    expect(getTaskpaneAsyncAnalysisSessionState()).toMatchObject({
      phase: "canceling",
      activeAnalysisId: "a-1",
    });

    clearTaskpaneAsyncAnalysisSession();
    expect(getTaskpaneAsyncAnalysisSessionState().phase).toBe("idle");
  });
});
