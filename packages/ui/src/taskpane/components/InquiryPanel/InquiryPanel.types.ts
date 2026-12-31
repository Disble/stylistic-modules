import type * as React from "react";
import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import type { ClassSlots } from "../../ClassSlots";
import type { InquiryAlternativeBase } from "../InquiryAlternatives";

/** Griffel class slots consumed by the inquiry panel. */
type InquiryPanelClasses = ClassSlots<
  | "root"
  | "header"
  | "back"
  | "icon"
  | "title"
  | "body"
  | "log"
  | "sr"
  | "mine"
  | "partial"
  | "permission"
  | "permissionQuestion"
  | "permissionActions"
  | "permissionAction"
  | "webNote"
>;

/** What the polite region announces next: a stable key, its text and the turn it belongs to, if any. */
export type InquiryPanelAnnouncement = Readonly<{
  key: string;
  text: string;
  turnId?: number;
}>;

/** The source the author just opened from a citation. */
export type InquiryPanelSelection = Readonly<{
  turnId: number;
  number: number;
  citationKey: string;
  focus: number;
}>;

/** Open state and base chosen for one alternative option. */
type InquiryAlternativeDisclosure = Readonly<{
  open: boolean;
  base?: InquiryAlternativeBase;
}>;

/** Which lists of the conversation are open and which source was chosen. */
export type InquiryPanelDisclosures = Readonly<{
  sources: Readonly<Record<number, boolean>>;
  activity: Readonly<Record<number, boolean>>;
  details: Readonly<Record<string, boolean>>;
  alternatives: Readonly<Record<string, InquiryAlternativeDisclosure>>;
  selection?: InquiryPanelSelection;
}>;

/** A turn whose steps or pending answer details are open. */
type InquiryPanelStepOwner = number | "pending";

/** What the inquiry panel shows and does. */
export type InquiryPanelViewModel = Readonly<{
  classes: InquiryPanelClasses;
  /** Text for the polite status region: one line per announcement, never a tick. */
  announcement: string;
  /** The open conversation; undefined while there is none. */
  inquiry: ResultsPanelInquiry | undefined;
  isReferenceOpen: boolean;
  isSourcesOpen: (turnId: number) => boolean;
  isActivityOpen: (owner: number) => boolean;
  isAlternativeOpen: (turnId: number, optionIndex: number) => boolean;
  alternativeBase: (turnId: number, optionIndex: number) => InquiryAlternativeBase | undefined;
  canUseAlternative: boolean;
  onUseAlternative: (text: string) => void;
  onToggleAlternative: (turnId: number, optionIndex: number) => void;
  onSelectAlternativeBase: (
    turnId: number,
    optionIndex: number,
    base: InquiryAlternativeBase
  ) => void;
  isDetailOpen: (owner: InquiryPanelStepOwner, index: number) => boolean;
  selection: InquiryPanelSelection | undefined;
  now: number;
  pendingStartedAt: number;
  onAllowWeb: () => void;
  onBack: () => void;
  onBodyRef: (element: HTMLDivElement | null) => void;
  onChangeModel: () => void;
  onCitationRef: (
    turnId: number,
    number: number,
    citationKey: string,
    element: HTMLButtonElement | null
  ) => void;
  onDeclineWeb: () => void;
  onDraftChange: (draft: string) => void;
  onModelChange: (model: string | undefined) => void;
  onModelSelectRef: (element: HTMLSelectElement | null) => void;
  onOpenCitation: (turnId: number, number: number, citationKey: string) => void;
  onOpenOriginal: (url: string) => void;
  onPanelKeyDown: (event: React.KeyboardEvent) => void;
  onQuestionKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onQuestionRef: (element: HTMLTextAreaElement | null) => void;
  onRetry: () => void;
  onRetryRef: (element: HTMLButtonElement | null) => void;
  onReturnToPassage: (turnId: number, number: number) => void;
  onSend: () => void;
  onStop: () => void;
  onToggleActivity: (turnId: number) => void;
  onToggleDetail: (owner: InquiryPanelStepOwner, index: number) => void;
  onToggleReference: () => void;
  onToggleSources: (turnId: number) => void;
  /** Remembers whether the conversation was at the end before new text arrives. */
  onBodyScroll: () => void;
  /** Remembers that the focus is on a step of the waiting question. */
  onPendingFocus: () => void;
  /** Keeps the summary button of the latest turn as a focus target. */
  onSummaryRef: (element: HTMLButtonElement | null) => void;
}>;

/** The mutable focus bookkeeping shared by the panel's refs and its waiting effect. */
export type InquiryFocusState = {
  atEnd: boolean;
  bodyElement: HTMLDivElement | null;
  modelSelect: HTMLSelectElement | null;
  pendingFocused: boolean;
  pendingWasWaiting: boolean;
  retryElement: HTMLButtonElement | null;
  summaryElement: HTMLButtonElement | null;
  restoreRetry: boolean;
  restoreSummary: boolean;
};
