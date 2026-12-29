/** Editorial content only, independent of the host's review state. */
export interface InquiryCard {
  id: string
  type: 'track-change' | 'comment-only'
  category: string
  severity?: 'low' | 'medium' | 'high'
  context: string
  anchor: string
  original?: string
  suggestedText?: string
  justification: string
}

/** Local input to the first turn, not a generated Hub API type. */
export interface EditorialInquiry {
  readonly question: string
  readonly card: Readonly<InquiryCard>
  readonly surrounding: { readonly before: string; readonly after: string }
}
