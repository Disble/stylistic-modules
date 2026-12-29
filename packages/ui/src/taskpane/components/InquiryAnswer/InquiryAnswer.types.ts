import type { InquiryAnswerPart, InquirySource } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** One answer part with a stable key for rendering. */
export type KeyedAnswerPart = InquiryAnswerPart & Readonly<{ key: string }>;

/** Griffel class slots consumed by the answer of a turn. */
export type InquiryAnswerClasses = ClassSlots<"answer" | "citation">;

/** Props of one turn's plain-text answer with its citation buttons. */
export type InquiryAnswerProps = Readonly<{
  answer: string;
  sources: readonly InquirySource[];
  onOpenCitation: (number: number) => void;
}>;
