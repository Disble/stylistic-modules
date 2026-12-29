import type * as React from "react";
import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by the inquiry panel. */
type InquiryPanelClasses = ClassSlots<
  | "root"
  | "header"
  | "title"
  | "conversation"
  | "exchange"
  | "question"
  | "answer"
  | "hint"
  | "composer"
  | "error"
  | "send"
>;

/** What the inquiry panel shows and does. */
export type InquiryPanelViewModel = Readonly<{
  classes: InquiryPanelClasses;
  /** The open conversation; undefined while there is none. */
  inquiry: ResultsPanelInquiry | undefined;
  isReferenceOpen: boolean;
  onBack: () => void;
  onDraftChange: (draft: string) => void;
  onPanelKeyDown: (event: React.KeyboardEvent) => void;
  onQuestionKeyDown: (event: React.KeyboardEvent) => void;
  onSend: () => void;
  onToggleReference: () => void;
}>;
