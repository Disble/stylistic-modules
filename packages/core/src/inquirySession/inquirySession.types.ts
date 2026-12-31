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
  /** Display name of the provider that serves the model, when the hub announces it. */
  provider?: string
}

/** One model offered by the hub, ordered with the usual one first and marked. */
export interface InquiryModelOption extends InquiryModel {
  isDefault: boolean
}

/** What a progress read returns: steps and the answer text written so far. */
export interface InquiryProgress {
  steps: InquiryStep[]
  partial?: string
}

/** Why an attempt stopped or failed. */
export type InquiryFailureKind = 'stopped' | 'connection' | 'quota' | 'other'

/** What interrupted an attempt; its model and provider stay as they were in that attempt. */
export interface InquiryFailure {
  kind: InquiryFailureKind
  /** The hub's problem code, when it gave one. */
  code?: string
  /** The model id used in that attempt, when models were announced. */
  model?: string
  /** Display name of the provider of that model, when announced. */
  provider?: string
}

/** One interrupted attempt, shown under its question until another question replaces it. */
export interface InquiryAttempt {
  question: string
  /** The attempt was a web search allowed by the author. */
  webAllowed: boolean
  model?: string
  modelName?: string
  provider?: string
  steps: InquiryStep[]
  /** Plain text written so far, without citations or Markdown marks. */
  partial?: string
  failure: InquiryFailure
  /** The attempt repeated an earlier failed attempt. */
  retried: boolean
  /** A retry wrote nothing and kept the earlier attempt's partial text. */
  keptEarlierPartial: boolean
}

/** One item of the visible conversation in order. */
export type InquiryHistoryItem =
  | { kind: 'turn'; id: number; turn: InquiryTurn }
  | { kind: 'attempt'; id: number; attempt: InquiryAttempt }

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
  /** The answer says the author declined the web search for this question. */
  webDeclined?: true
  /** The author asked something else without answering the web permission. */
  webSkipped?: true
}

/** One piece of an answer: plain text or a citation, with its emphasis. */
export type InquiryAnswerPart =
  | { type: 'text'; text: string; strong: boolean; emphasized: boolean }
  | { type: 'citation'; number: number; source: InquirySource; strong: boolean; emphasized: boolean }
