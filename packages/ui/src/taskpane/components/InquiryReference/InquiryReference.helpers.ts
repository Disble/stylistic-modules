import type { InquiryCard } from "@stylistic/core";
import { INQUIRY_REFERENCE_COPY } from "./InquiryReference.constants";
import type { InquiryReferenceTexts } from "./InquiryReference.types";

/** The texts of the card: the original, its proposal when it changes the text, and the justification. */
export function buildInquiryReferenceTexts(card: Readonly<InquiryCard>): InquiryReferenceTexts {
  const original = card.original ?? card.anchor;
  if (card.type === "comment-only") {
    return { original, justification: card.justification, isComment: true };
  }
  return {
    original,
    // An empty replacement deletes the text in every host.
    proposal: card.suggestedText || INQUIRY_REFERENCE_COPY.removal,
    justification: card.justification,
    isComment: false,
  };
}
