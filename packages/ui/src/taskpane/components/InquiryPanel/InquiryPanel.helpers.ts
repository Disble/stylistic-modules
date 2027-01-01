import {
  INQUIRY_CONTINUITY_COPY,
  inquiryInterruptedAnnouncement,
  inquiryNotice,
  inquiryRetryWillUseAnnouncement,
  inquiryStepLabel,
  inquiryStepsSummary,
} from "@stylistic/core";
import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import { INQUIRY_PANEL_COPY } from "./InquiryPanel.constants";
import type {
  InquiryFocusState,
  InquiryPanelAnnouncement,
  InquiryPanelSelection,
} from "./InquiryPanel.types";

/** The citation key chosen for a turn, when the selection belongs to it. */
export function selectedCitationKey(
  selection: InquiryPanelSelection | undefined,
  turnId: number
): string | undefined {
  return selection?.turnId === turnId ? selection.citationKey : undefined;
}

/** The source number chosen for a turn, when the selection belongs to it. */
export function selectedSourceNumber(
  selection: InquiryPanelSelection | undefined,
  turnId: number
): number | undefined {
  return selection?.turnId === turnId ? selection.number : undefined;
}

/** Works out the next polite announcement from what the conversation holds. */
export function inquiryPanelAnnouncement(
  inquiry: ResultsPanelInquiry | undefined,
  isPending: boolean,
  pendingStartedAt: number
): InquiryPanelAnnouncement {
  if (inquiry === undefined) return { key: "", text: "" };
  if (isPending) {
    const steps = inquiry.pendingSteps;
    let runningIndex = -1;
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      const candidate = steps[index];
      if (candidate !== undefined && candidate.state === "running") {
        runningIndex = index;
        break;
      }
    }
    if (runningIndex >= 0) {
      const running = steps[runningIndex];
      if (running !== undefined) {
        return {
          key: `pending:${pendingStartedAt}:${runningIndex}:${running.kind}:${running.query ?? ""}`,
          text: inquiryStepLabel(running),
        };
      }
    }
    if (steps.length === 0) {
      return {
        key: `pending:${pendingStartedAt}:waiting`,
        text: inquiryStepLabel({ kind: "write_answer", state: "running", durationMs: 0 }),
      };
    }
    return { key: "", text: "" };
  }
  const last = inquiry.history.length > 0 ? inquiry.history[inquiry.history.length - 1] : undefined;
  if (last === undefined) return { key: "", text: "" };
  if (last.kind === "attempt") {
    if (last.attempt.failure.model !== inquiry.selectedModel) {
      return {
        key: `model:${last.id}:${inquiry.selectedModel ?? ""}`,
        text: inquiryRetryWillUseAnnouncement(inquiry.selectedModel, inquiry.models),
      };
    }
    return {
      key: `attempt:${last.id}`,
      text: inquiryInterruptedAnnouncement(
        last.attempt,
        inquiryNotice(last.attempt.failure, inquiry.selectedModel, inquiry.models)
      ),
    };
  }
  const turn = last.turn;
  if (turn.webDeclined) {
    return {
      key: `turn:${turn.id}:web-declined`,
      text: INQUIRY_CONTINUITY_COPY.webDeclinedAnnouncement,
      turnId: turn.id,
    };
  }
  const summary =
    turn.steps.length > 0
      ? inquiryStepsSummary(turn.steps, turn.sources, turn.elapsedMs)
      : INQUIRY_PANEL_COPY.answerReady;
  return {
    key: `turn:${turn.id}:${inquiry.canAllowWeb ? "permission" : "done"}`,
    text: inquiry.canAllowWeb ? `${summary}. ${INQUIRY_PANEL_COPY.webQuestion}` : summary,
    turnId: turn.id,
  };
}

/** Whether the focus moved to another live element outside the waiting controls. */
function focusMovedElsewhere(
  doc: Pick<Document, "activeElement" | "body" | "documentElement"> | undefined
): boolean {
  if (!doc) return false;
  const active = doc.activeElement;
  return (
    !!active &&
    active !== doc.body &&
    active !== doc.documentElement &&
    active.isConnected !== false
  );
}

/** Whether the focused element disappeared while the question waited. */
function focusLost(
  doc: Pick<Document, "activeElement" | "body" | "documentElement"> | undefined
): boolean {
  if (!doc) return false;
  const active = doc.activeElement;
  return (
    !active || active === doc.body || active === doc.documentElement || active.isConnected === false
  );
}

/** Where the focus goes once a waiting question ends. */
function waitFocusAction(
  lastHistory: ResultsPanelInquiry["history"][number] | undefined,
  pendingFocused: boolean,
  lost: boolean
): "retry" | "summary" | "question" | "none" {
  if (lastHistory?.kind === "attempt") return lost || pendingFocused ? "retry" : "none";
  if (!pendingFocused) return "none";
  if (lastHistory?.kind === "turn" && lastHistory.turn.steps.length > 0) return "summary";
  return "question";
}

/** Sends focus to the retry, summary or question control once a wait ends. */
function applyWaitFocusAction(
  state: InquiryFocusState,
  focusTarget: { element: HTMLTextAreaElement | null },
  action: "retry" | "summary" | "question" | "none"
): void {
  if (action === "retry") {
    if (state.retryElement) state.retryElement.focus();
    else state.restoreRetry = true;
    return;
  }
  if (action === "summary") {
    if (state.summaryElement) state.summaryElement.focus();
    else state.restoreSummary = true;
    return;
  }
  if (action === "question") focusTarget.element?.focus();
  else state.restoreSummary = false;
}

/** Keeps the focus meaningful when a waiting question ends or stops. */
export function settleWaitFocus(
  state: InquiryFocusState,
  inquiry: ResultsPanelInquiry | undefined,
  isPending: boolean,
  lastHistory: ResultsPanelInquiry["history"][number] | undefined,
  focusTarget: { element: HTMLTextAreaElement | null }
): void {
  if (isPending && inquiry !== undefined) {
    state.pendingWasWaiting = true;
    state.restoreSummary = false;
    state.restoreRetry = false;
    return;
  }
  const wasWaiting = state.pendingWasWaiting;
  state.pendingWasWaiting = false;
  if (!wasWaiting || inquiry === undefined) {
    state.pendingFocused = false;
    state.restoreSummary = false;
    return;
  }
  if (lastHistory?.kind === "attempt" && state.bodyElement) {
    state.bodyElement.scrollTop = state.bodyElement.scrollHeight;
    state.atEnd = true;
  }
  const doc = typeof document !== "undefined" ? document : undefined;
  if (focusMovedElsewhere(doc)) {
    state.pendingFocused = false;
    state.restoreSummary = false;
    state.restoreRetry = false;
    return;
  }
  const action = waitFocusAction(lastHistory, state.pendingFocused, focusLost(doc));
  state.pendingFocused = false;
  applyWaitFocusAction(state, focusTarget, action);
}
