import type { EditorialInquiry, InquiryCard } from './editorialInquiry.types'

/** Capture only the selected card and caller-supplied excerpt, never the host's live objects. */
export function captureEditorialInquiry(
  question: string,
  source: InquiryCard & { proposed?: string },
  surrounding: EditorialInquiry['surrounding']
): EditorialInquiry {
  const { id, type, category, context, anchor, justification, severity, original } = source
  const card: InquiryCard = { id, type, category, context, anchor, justification }
  if (severity !== undefined) card.severity = severity
  if (original !== undefined) card.original = original
  // Obsidian calls the replacement proposed. Empty means deletion in all hosts.
  const replacement = source.suggestedText ?? source.proposed
  if (replacement !== undefined) card.suggestedText = replacement
  return { question, card, surrounding: { before: surrounding.before, after: surrounding.after } }
}

/** Whether both cards carry the same text, as the shared panel compares them before keeping a conversation. */
export function sameInquiryCard(card: InquiryCard, candidate: InquiryCard): boolean {
  return (
    card.context === candidate.context &&
    (card.original ?? card.anchor) === (candidate.original ?? candidate.anchor) &&
    card.suggestedText === candidate.suggestedText &&
    card.justification === candidate.justification
  )
}
