import type { InquiryActivity } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by the activity summary of a turn. */
export type InquiryActivityClasses = ClassSlots<
  "activity" | "toggle" | "activityList" | "activityError"
>;

/** Props of one turn's collapsed activity summary. */
export type InquiryActivityProps = Readonly<{
  activity: readonly InquiryActivity[];
  isOpen: boolean;
  onToggle: () => void;
}>;
