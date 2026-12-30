import { inquiryDuration, inquiryStepLabel } from "@stylistic/core";
import type { InquiryStep } from "@stylistic/core";
import type { InquiryStepBase } from "./InquiryActivity.types";

/** The visible text of a finished step line: what it did and how long it took. */
export function finishedStepText(step: InquiryStep): string {
  return `${inquiryStepLabel(step)} · ${inquiryDuration(step.durationMs)}`;
}

/** The elapsed time of a running step, counting from the last poll or from when the wait began. */
export function runningStepDuration(
  step: InquiryStep,
  now: number,
  stepsAt: number,
  startedAt: number
): number {
  const base = stepsAt > 0 ? stepsAt : startedAt > 0 ? startedAt : now;
  const reported =
    typeof step.durationMs === "number" && isFinite(step.durationMs) && step.durationMs > 0
      ? step.durationMs
      : 0;
  const sincePoll = typeof now === "number" && isFinite(now) ? Math.max(0, now - base) : 0;
  return reported + sincePoll;
}

/** The line shown while waiting when no step has arrived yet (an older hub or before the first poll). */
export function waitingStep(): InquiryStepBase {
  return {
    kind: "write_answer",
    state: "running",
    durationMs: 0,
    label: inquiryStepLabel({ kind: "write_answer", state: "running", durationMs: 0 }),
  };
}
