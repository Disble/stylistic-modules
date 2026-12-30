import type { EditorialInquiry } from '../editorialInquiry/editorialInquiry.types'

/** One supporting source the investigator consulted. */
export interface InquirySource {
  number: number
  title: string
  url: string
  kind: 'specialist' | 'web'
  consultedAt?: string
  /** Literal text the tool returned for this source, up to 280 characters. */
  excerpt?: string
}

/** One offered wording for the card's passage. */
export interface InquiryAlternative {
  /** One short sentence saying what this option keeps or changes. */
  intent: string
  /** Complete wording that can replace the card's passage as it is. */
  text: string
}

/** The optional alternatives a reply may carry. */
export interface InquiryAlternatives {
  title: string
  options: InquiryAlternative[]
}

/** One tool the investigator ran while answering. */
export interface InquiryActivity {
  tool: string
  query: string
  outcome: 'ok' | 'error'
  durationMs: number
}

/** The parts a question goes through, as the hub reports them. */
export type InquiryStepKind = 'read_card' | 'search_rae' | 'read_rae_entry' | 'search_web' | 'write_answer'

/** Whether a step is still running or ended well or badly. */
export type InquiryStepState = 'running' | 'ok' | 'error'

/** One step of a question and its duration so far. */
export interface InquiryStep {
  kind: InquiryStepKind
  state: InquiryStepState
  durationMs: number
  query?: string
  result?: string
}

/** One model the hub offers; `id` is `provider/model`. */
export interface InquiryModel {
  id: string
  name: string
}

/** One model offered by the hub, ordered with the usual one first and marked. */
export interface InquiryModelOption extends InquiryModel {
  isDefault: boolean
}

/** What the hub announced about access and the newer capabilities. */
export interface InquiryAvailability {
  available: boolean
  progress: boolean
  alternatives?: boolean
  proposalText?: boolean
  models?: readonly InquiryModel[]
  defaultModel?: string | null
}

/** One label and value of a step's detail box. */
export interface InquiryDetailPair {
  label: string
  value: string
}

/** What was really sent with the card, for the detail of a `read_card` step. */
export interface InquirySentContext {
  card?: {
    original?: string
    anchor?: string
    suggestedText?: string
    justification?: string
  }
  surrounding?: { readonly before: string; readonly after: string }
}

/** Only the first question sends the captured text; permission is sent only to repeat the last one. */
export type AskInquiry = (
  request:
    | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
    | {
        threadId: string
        question: string
        allowWeb?: true
        progressId?: string
        model?: string
        alternatives?: true
        currentText?: string
      }
) => Promise<InquiryReply>

/** What one answer carries besides the thread; an older hub omits all of it. */
export interface InquiryReply {
  threadId: string
  answer: string
  sources?: InquirySource[]
  alternatives?: InquiryAlternatives
  activity?: InquiryActivity[]
  steps?: InquiryStep[]
  /** Real time of the question, when the hub reported it; parallel lookups overlap the steps' sum. */
  elapsedMs?: number
  webSuggested?: boolean
}

/** One successful exchange in the visible conversation. */
export interface InquiryTurn {
  question: string
  answer: string
  sources: InquirySource[]
  alternatives?: InquiryAlternatives
  activity: InquiryActivity[]
  steps: InquiryStep[]
  /** Real time of the question, when the hub reported it. */
  elapsedMs?: number
  webSuggested: boolean
  /** The question was repeated because the author allowed the web. */
  webAllowed: boolean
}

/** One piece of an answer: plain text or a citation, with its emphasis. */
export type InquiryAnswerPart =
  | { type: 'text'; text: string; strong: boolean; emphasized: boolean }
  | { type: 'citation'; number: number; source: InquirySource; strong: boolean; emphasized: boolean }
