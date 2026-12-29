import type { InquirySource } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by the sources list of a turn. */
export type InquirySourcesClasses = ClassSlots<
  | "sources"
  | "toggle"
  | "sourceList"
  | "source"
  | "sourceSelected"
  | "sourceNumber"
  | "sourceMain"
  | "sourceTitle"
  | "sourceMeta"
  | "sourceOriginal"
>;

/** Props of one turn's collapsed sources list. */
export type InquirySourcesProps = Readonly<{
  turnId: number;
  sources: readonly InquirySource[];
  isOpen: boolean;
  selected: number | undefined;
  selectionFocus: number | undefined;
  onToggle: () => void;
  onOpenOriginal: (url: string) => void;
}>;
