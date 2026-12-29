import type { InquiryCard } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Props of the foldable reminder of the card an inquiry is about. */
export type InquiryReferenceProps = Readonly<{
  /** The card as the inquiry captured it. */
  card: Readonly<InquiryCard>;
  isOpen: boolean;
  onToggle: () => void;
}>;

/** One text of the card and what it is. */
export type InquiryReferenceRow = Readonly<{ label: string; text: string }>;

/** Griffel class slots consumed by the card reference. */
export type InquiryReferenceClasses = ClassSlots<"root" | "toggle" | "rows" | "label" | "text">;
