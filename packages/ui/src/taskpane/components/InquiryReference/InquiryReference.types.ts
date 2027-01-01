import type { InquiryCard } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Props of the foldable reminder of the card an inquiry is about. */
export type InquiryReferenceProps = Readonly<{
  /** The card as the inquiry captured it. */
  card: Readonly<InquiryCard>;
  isOpen: boolean;
  onToggle: () => void;
}>;

/** The texts of the card in reading order. */
export type InquiryReferenceTexts = Readonly<{
  original: string;
  proposal?: string;
  justification: string;
  isComment: boolean;
}>;

/** Griffel class slots consumed by the card reference. */
export type InquiryReferenceClasses = ClassSlots<
  | "root"
  | "toggle"
  | "toggleIcon"
  | "toggleIconClosed"
  | "title"
  | "short"
  | "original"
  | "proposal"
  | "foldedLine"
  | "detail"
  | "group"
  | "fieldLabel"
  | "justification"
  | "srOnly"
  | "badgeRow"
  | "categoryPill"
  | "severityIndicator"
  | "severityDot"
  | "severityLabel"
  | "categoryPill"
>;
