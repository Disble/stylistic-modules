import type {
  HubAnalysis as ContractAnalysis,
  HubAnalysisRequestBody as ContractAnalysisRequestBody,
  HubPreferences,
  HubStatus as ContractStatus
} from '@stylistic/hub-contract'
import type { HubApplyFailureBody as ApplyFailureBody } from '@stylistic/hub-contract'

/** `GET /status` response. */
export type HubStatus = ContractStatus

/** `POST /documents/{documentId}/analyses` request body. */
export type HubAnalysisRequestBody = ContractAnalysisRequestBody

/** An analysis as the hub returns it from start, read and cancel. */
export type HubAnalysis = ContractAnalysis

/** `GET` and `PUT /preferences`: the hub's copy of what the user keeps across documents. */
export type UserPreferences = HubPreferences

/**
 * `POST /inquiries` request body: a first question with its card and excerpt, or the next one of a thread.
 * Written by hand while no released server has the route; then it comes from `@stylistic/hub-contract`.
 */
export type InquiryRequest =
  | {
      question: string
      card: {
        id: string
        type: 'track-change' | 'comment-only'
        category: string
        severity?: 'low' | 'medium' | 'high'
        context: string
        anchor: string
        original?: string
        /** Required by the hub in a track-change, where an empty text deletes; refused in a comment-only. */
        suggestedText?: string
        justification: string
      }
      surrounding: { before: string; after: string }
      /** Sent only after a reply with `webSuggested`, never by default. */
      allowWeb?: true
      /** Made by the client for each question, sent only when the hub announced progress. */
      progressId?: string
      /** One model of the availability list, sent only when the hub announced models. */
      model?: string
      /** Sent only when the hub announced alternatives. */
      alternatives?: true
    }
  | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string }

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
  intent: string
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

/** One model the signed-in providers offer; `id` is `provider/model`. */
export interface InquiryModel {
  id: string
  name: string
}

/** `GET /inquiries/availability`: access and the newer capabilities this hub announced. */
export interface InquiryAvailability {
  available: boolean
  progress: boolean
  alternatives?: boolean
  proposalText?: boolean
  models?: InquiryModel[]
  defaultModel?: string | null
}

/** `POST /inquiries` response: the answer, the thread, and what the hub reports when it knows how. */
export interface InquiryReply {
  threadId: string
  answer: string
  sources?: InquirySource[]
  alternatives?: InquiryAlternatives
  activity?: InquiryActivity[]
  steps?: InquiryStep[]
  /** Real time of the question, when the hub reported it. */
  elapsedMs?: number
  webSuggested?: true
}

/** A request the client sends. */
export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT'
  url: string
  headers: { [name: string]: string }
  body?: string
}

/** What came back. */
export interface HttpResponse {
  status: number
  body: string
}

/** Sends one request. */
type RequestFn = (request: HttpRequest) => Promise<HttpResponse>

/** What the pane needs of `GET /status`. */
export interface Readiness {
  ready: boolean
  reason?: string
  version?: string
}

/** An error with the HTTP status when there was an answer. */
export interface HubError extends Error {
  /** HTTP status; missing when the request never got an answer. */
  status?: number
  /** The problem code the hub gave (`no_model`, ...), when the answer carried one. */
  code?: string
}

/** The hub API v1 client. */
export interface Hub {
  status(): Promise<Readiness>
  start(documentId: string, body: HubAnalysisRequestBody): Promise<HubAnalysis>
  poll(analysisId: string): Promise<HubAnalysis>
  cancel(analysisId: string): Promise<void>
  /** The author's comment is trimmed and left out when empty; the contract allows 4000 characters. */
  feedback(suggestionId: string, action: 'accept' | 'reject', comment?: string, proposal?: { text: string; origin: 'alternative' | 'author' }): Promise<void>
  /** Asks about a suggestion without resolving it. One request, never retried: each one spends a model call. Needs the `inquiries` scope. */
  inquire(body: InquiryRequest): Promise<InquiryReply>
  /** Whether this caller has inquiry access on this server; not a model readiness check. */
  canInquire(): Promise<boolean>
  /** The availability details of this hub, including whether it announces progress and models. */
  inquiryAvailability?(): Promise<InquiryAvailability>
  /** Reads the live steps of one question; an unknown id answers an empty list. */
  inquiryProgress?(progressId: string): Promise<InquiryStep[]>
  /** Reads the user's preferences. Needs the `preferences` scope. */
  preferences(): Promise<UserPreferences>
  /** Saves the correction instructions (null clears them) and returns what the hub kept. */
  savePreferences(correctionInstructions: string | null): Promise<UserPreferences>
  /** Posts one apply failure to the hub's diagnostics log. Needs the `diagnostics` scope. Never rejects. */
  reportApplyFailure(body: ApplyFailureBody): Promise<void>
}

/** What a hub client is built from. */
export interface HubOptions {
  baseUrl: string
  token: string
  request?: RequestFn
  /** Waits `ms` milliseconds; replaced in tests so they do not sleep. */
  wait?: (ms: number) => Promise<void>
}