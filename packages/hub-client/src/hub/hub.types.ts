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
    }
  | { threadId: string; question: string; allowWeb?: true }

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

/** `POST /inquiries` response: the answer, the thread, and what the hub reports when it knows how. */
export interface InquiryReply {
  threadId: string
  answer: string
  sources?: InquirySource[]
  activity?: InquiryActivity[]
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
  feedback(suggestionId: string, action: 'accept' | 'reject', comment?: string): Promise<void>
  /** Asks about a suggestion without resolving it. One request, never retried: each one spends a model call. Needs the `inquiries` scope. */
  inquire(body: InquiryRequest): Promise<InquiryReply>
  /** Whether this caller has inquiry access on this server; not a model readiness check. */
  canInquire(): Promise<boolean>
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