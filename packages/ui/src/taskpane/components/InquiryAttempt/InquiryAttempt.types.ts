import type {
  InquiryAttempt as InquiryAttemptModel,
  InquiryModelOption,
  InquirySentContext,
} from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by one interrupted attempt. */
export type InquiryAttemptClasses = ClassSlots<
  | "question"
  | "allowed"
  | "partial"
  | "partialMark"
  | "notice"
  | "noticeStopped"
  | "noticeTitle"
  | "noticeHelp"
  | "noticeActions"
  | "noticeButton"
  | "noticePrimary"
  | "noticeIconWarning"
  | "noticeIconStopped"
  | "retryIcon"
  | "small"
>;

/** Props of one interrupted attempt in the visible conversation. */
export type InquiryAttemptProps = Readonly<{
  attempt: InquiryAttemptModel;
  sent: InquirySentContext;
  selectedModel: string | undefined;
  models: readonly InquiryModelOption[];
  showNotice: boolean;
  isActivityOpen: boolean;
  isDetailOpen: (index: number) => boolean;
  onToggleActivity: () => void;
  onToggleDetail: (index: number) => void;
  onRetry: () => void;
  onChangeModel: () => void;
  retryRef?: (element: HTMLButtonElement | null) => void;
}>;
