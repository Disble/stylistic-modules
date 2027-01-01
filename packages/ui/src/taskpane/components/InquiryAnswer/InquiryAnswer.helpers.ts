import type { InquiryAnswerPart } from "@stylistic/core";
import type { AnswerTextPart, KeyedAnswerPart } from "./InquiryAnswer.types";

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

/** Splits the parts at line breaks so each paragraph is rendered on its own line. */
export function splitAnswerParagraphs(parts: readonly KeyedAnswerPart[]): KeyedAnswerPart[][] {
  const paragraphs: KeyedAnswerPart[][] = [];
  let current: KeyedAnswerPart[] = [];
  let fragment = 0;
  const endParagraph = (): void => {
    if (current.length > 0) {
      paragraphs.push(current);
      current = [];
    }
  };
  for (const part of parts) {
    if (part.type !== "text") {
      current.push(part);
      continue;
    }
    const segments = part.text.split("\n");
    for (let index = 0; index < segments.length; index += 1) {
      if (index > 0) {
        endParagraph();
      }
      const segment = segments[index];
      if (segment) {
        fragment += 1;
        current.push({ ...part, text: segment, key: `${part.key}-${fragment}` });
      }
    }
  }
  endParagraph();
  return paragraphs.length > 0 ? paragraphs : [[]];
}

/** Splits the text before a citation into leading text and the last word kept beside the citation. */
export function splitClaimBeforeCitation(parts: readonly AnswerTextPart[]): Readonly<{
  leading: AnswerTextPart[];
  lastWord: AnswerTextPart[];
}> {
  const trimmed: AnswerTextPart[] = parts.map((part) => ({ ...part }));
  while (trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1] as AnswerTextPart;
    const text = last.text.replace(/\s+$/, "");
    if (text !== "") {
      if (text !== last.text) {
        trimmed[trimmed.length - 1] = { ...last, text };
      }
      break;
    }
    trimmed.pop();
  }
  if (trimmed.length === 0) {
    return { leading: [], lastWord: [] };
  }
  const lastIndex = trimmed.length - 1;
  const last = trimmed[lastIndex] as AnswerTextPart;
  const match = /(\S+)$/.exec(last.text) as RegExpExecArray;
  const word = match[1] as string;
  const before = last.text.slice(0, match.index);
  const leading = trimmed.slice(0, lastIndex);
  if (before) {
    leading.push({ ...last, text: before, key: `${last.key}-lead` });
  }
  return {
    leading,
    lastWord: [{ ...last, text: word, key: `${last.key}-word` }],
  };
}
