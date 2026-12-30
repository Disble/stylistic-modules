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

/** Where the suggestion sits in the document a host read. */
export interface InquiryDocumentPlace {
  /** Zero-based paragraph index. */
  readonly paragraph: number
  /** Offset in that paragraph where the suggestion starts. */
  readonly from: number
  /** Offset in that paragraph where it ends. */
  readonly to: number
}

/** Text or paragraphs a host reads for an inquiry, with the place it already knows when it has one. */
export type InquiryDocument =
  | { readonly text: string; readonly range?: { readonly from: number; readonly to: number } }
  | { readonly paragraphs: readonly string[]; readonly place?: InquiryDocumentPlace }
