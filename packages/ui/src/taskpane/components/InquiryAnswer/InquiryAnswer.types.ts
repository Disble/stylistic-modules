import type { InquiryAnswerPart, InquirySource } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** One answer part with a stable key for rendering. */
export type KeyedAnswerPart = InquiryAnswerPart & Readonly<{ key: string }>;

/** A plain text part of an answer with its rendering key. */
export type AnswerTextPart = Extract<KeyedAnswerPart, { type: "text" }>;

/** Griffel class slots consumed by the answer of a turn. */
export type InquiryAnswerClasses = ClassSlots<
  | "answer"
  | "answerHead"
  | "avatar"
  | "cited"
  | "citedPlain"
  | "claim"
  | "claimSelected"
  | "keep"
  | "citation"
  | "citationHover"
  | "citationSelected"
  | "declinedLine"
  | "declinedIcon"
>;

/** Props of one turn's plain-text answer with its citation buttons. */
export type InquiryAnswerProps = Readonly<{
  answer: string;
  sources: readonly InquirySource[];
  selectedCitationKey?: string;
  onOpenCitation: (number: number, citationKey: string) => void;
  onCitationRef: (number: number, citationKey: string, element: HTMLButtonElement | null) => void;
}>;
