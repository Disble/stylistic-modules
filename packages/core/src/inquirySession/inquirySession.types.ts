import type { EditorialInquiry } from '../editorialInquiry/editorialInquiry.types'

/** One supporting source the investigator consulted. */
export interface InquirySource {
  number: number
  title: string
  url: string
  kind: 'specialist' | 'web'
  consultedAt?: string
}

/** One tool the investigator ran while answering. */
export interface InquiryActivity {
  tool: string
  query: string
  outcome: 'ok' | 'error'
  durationMs: number
}

/** Only the first question sends the captured text; permission is sent only to repeat the last one. */
export type AskInquiry = (
  request:
    | (EditorialInquiry & { allowWeb?: true })
    | { threadId: string; question: string; allowWeb?: true }
) => Promise<InquiryReply>

/** What one answer carries besides the thread; an older hub omits all of it. */
export interface InquiryReply {
  threadId: string
  answer: string
  sources?: InquirySource[]
  activity?: InquiryActivity[]
  webSuggested?: boolean
}

/** One successful exchange in the visible conversation. */
export interface InquiryTurn {
  question: string
  answer: string
  sources: InquirySource[]
  activity: InquiryActivity[]
  webSuggested: boolean
  /** The question was repeated because the author allowed the web. */
  webAllowed: boolean
}

/** One piece of an answer: plain text or a citation, with its emphasis. */
export type InquiryAnswerPart =
  | { type: 'text'; text: string; strong: boolean; emphasized: boolean }
  | { type: 'citation'; number: number; source: InquirySource; strong: boolean; emphasized: boolean }
