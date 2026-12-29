import type { InquiryCard } from "@stylistic/core";
import { INQUIRY_REFERENCE_COPY } from "./InquiryReference.constants";
import type { InquiryReferenceRow } from "./InquiryReference.types";

/** The texts of the card in reading order: the first two are enough to recognize it when folded. */
export function buildInquiryReferenceRows(card: Readonly<InquiryCard>): InquiryReferenceRow[] {
  const copy = INQUIRY_REFERENCE_COPY;
  const original = { label: copy.original, text: card.original ?? card.anchor };
  if (card.type === "comment-only") {
    return [original, { label: copy.comment, text: card.justification }];
  }
  return [
    original,
    // An empty replacement deletes the text in every host.
    { label: copy.proposal, text: card.suggestedText || copy.removal },
    { label: copy.explanation, text: card.justification },
  ];
}
