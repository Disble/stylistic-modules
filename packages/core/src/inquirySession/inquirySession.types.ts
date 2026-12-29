import type { EditorialInquiry } from '../editorialInquiry/editorialInquiry.types'

/** Only the first question sends the captured text. */
export type AskInquiry = (
  request: EditorialInquiry | { threadId: string; question: string }
) => Promise<{ threadId: string; answer: string }>

/** One successful exchange in the visible conversation. */
export interface InquiryTurn {
  question: string
  answer: string
}
