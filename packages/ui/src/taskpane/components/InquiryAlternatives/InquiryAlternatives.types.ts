import type { InquiryAlternatives, InquiryCard } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** The two texts an alternative can be compared with. */
export type InquiryAlternativeBase = "original" | "initial";

/** The texts of the card that are available to compare with. */
export type InquiryAlternativeBases = Readonly<{
  original?: string;
  initial?: string;
}>;

/** The alternative panel part of the card an inquiry is about. */
export type InquiryAlternativeCard = Readonly<
  Pick<InquiryCard, "type" | "anchor" | "original" | "suggestedText">
>;

/** Griffel class slots consumed by the alternatives of a turn. */
export type InquiryAlternativesClasses = ClassSlots<
  | "alternatives"
  | "title"
  | "list"
  | "option"
  | "small"
  | "text"
  | "toggle"
  | "toggleOpen"
  | "toggleIcon"
  | "toggleIconOpen"
  | "diff"
  | "bases"
  | "basesLabel"
  | "chip"
  | "chipSelected"
  | "diffText"
  | "removed"
  | "added"
  | "srOnly"
  | "use"
  | "note"
>;

/** Props of one turn's alternatives with their differences. */
export type InquiryAlternativesProps = Readonly<{
  alternatives: InquiryAlternatives;
  card: InquiryAlternativeCard;
  isOpen: (optionIndex: number) => boolean;
  baseOf: (optionIndex: number) => InquiryAlternativeBase | undefined;
  onToggle: (optionIndex: number) => void;
  onSelectBase: (optionIndex: number, base: InquiryAlternativeBase) => void;
  /** Opens this option in the card field; absent when the host cannot update proposals. */
  onUse?: (text: string) => void;
}>;
