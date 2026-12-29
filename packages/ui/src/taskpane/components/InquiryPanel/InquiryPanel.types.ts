import type * as React from "react";
import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by the inquiry panel. */
type InquiryPanelClasses = ClassSlots<
  | "root"
  | "header"
  | "title"
  | "conversation"
  | "waiting"
  | "question"
  | "permission"
  | "permissionQuestion"
  | "permissionActions"
  | "note"
  | "hint"
  | "composer"
  | "error"
  | "send"
>;

/** The source the author just opened from a citation. */
export type InquiryPanelSelection = Readonly<{
  turnId: number;
  number: number;
  focus: number;
}>;

/** Which lists of the conversation are open and which source was chosen. */
export type InquiryPanelDisclosures = Readonly<{
  sources: Readonly<Record<number, boolean>>;
  activity: Readonly<Record<number, boolean>>;
  selection?: InquiryPanelSelection;
}>;

/** What the inquiry panel shows and does. */
export type InquiryPanelViewModel = Readonly<{
  classes: InquiryPanelClasses;
  /** The open conversation; undefined while there is none. */
  inquiry: ResultsPanelInquiry | undefined;
  isReferenceOpen: boolean;
  isSourcesOpen: (turnId: number) => boolean;
  isActivityOpen: (turnId: number) => boolean;
  selection: InquiryPanelSelection | undefined;
  onAllowWeb: () => void;
  onBack: () => void;
  onDeclineWeb: () => void;
  onDraftChange: (draft: string) => void;
  onOpenCitation: (turnId: number, number: number) => void;
  onOpenOriginal: (url: string) => void;
  onPanelKeyDown: (event: React.KeyboardEvent) => void;
  onQuestionKeyDown: (event: React.KeyboardEvent) => void;
  onQuestionRef: (element: HTMLElement | null) => void;
  onSend: () => void;
  onToggleActivity: (turnId: number) => void;
  onToggleReference: () => void;
  onToggleSources: (turnId: number) => void;
}>;
