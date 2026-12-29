import type { InquiryAnswerPart } from "@stylistic/core";
import type { KeyedAnswerPart } from "./InquiryAnswer.types";

/** Accessible name of a citation button. */
export function citationLabel(number: number, title: string): string {
  return `Ver fuente ${number}: ${title}`;
}

/** Gives every part of an answer a stable key, even when a citation repeats. */
export function keyAnswerParts(parts: readonly InquiryAnswerPart[]): KeyedAnswerPart[] {
  let citations = 0;
  let texts = 0;
  return parts.map((part) => {
    if (part.type === "citation") {
      citations += 1;
      return { ...part, key: `citation-${part.number}-${part.source.url}-${citations}` };
    }
    texts += 1;
    return { ...part, key: `text-${texts}` };
  });
}
