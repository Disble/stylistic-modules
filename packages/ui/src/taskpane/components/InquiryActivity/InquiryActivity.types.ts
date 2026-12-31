import type { InquiryAttempt, InquirySentContext, InquiryStep } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** One step shown while the hub has not reported any; announces the answer being written. */
export type InquiryStepBase = Readonly<{
  kind: InquiryStep["kind"];
  state: "running";
  durationMs: 0;
  label: string;
}>;

/** Timing of the live steps while the answer is pending. */
type InquiryPendingTiming = Readonly<{
  /** When the last poll arrived, or zero before the first one. */
  stepsAt: number;
  /** When the wait shown on screen began. */
  startedAt: number;
  /** The clock of the last local tick. */
  now: number;
}>;

/** Griffel class slots consumed by the activity block of a turn. */
export type InquiryActivityClasses = ClassSlots<
  | "activity"
  | "summary"
  | "stepLine"
  | "clickable"
  | "steps"
  | "stepsIndented"
  | "live"
  | "liveDot"
  | "liveLabel"
  | "elapsed"
  | "check"
  | "dismiss"
  | "plainSummary"
  | "chevron"
  | "chevronOpen"
  | "stepDetail"
  | "detailTerm"
  | "detailValue"
>;

/** Props of the activity block shown beside the avatar of one answer. */
export type InquiryActivityProps = Readonly<{
  /** The steps of the answer, or the live steps while it is pending. */
  steps: readonly InquiryStep[];
  /** What was really sent with the card, for the detail of a `read_card` step. */
  sent: InquirySentContext;
  /** The summary line of a finished answer. */
  summary: string;
  /** Whether the finished steps list is open. */
  isOpen: boolean;
  /** Whether the detail box of the step at this position is open. */
  openDetail: (index: number) => boolean;
  /** Opens or closes the finished steps list. */
  onToggle: () => void;
  /** Opens or closes the detail box of a step. */
  onToggleDetail: (index: number) => void;
  /** Tells the panel that a waiting step just received the focus. */
  onPendingFocus?: () => void;
  /** Receives the summary button so the panel can put the focus back on it. */
  summaryRef?: (element: HTMLButtonElement | null) => void;
  /** Present only while the answer is pending. */
  pending?: InquiryPendingTiming;
  /** Present only for an interrupted attempt. */
  attempt?: InquiryAttempt;
}>;
