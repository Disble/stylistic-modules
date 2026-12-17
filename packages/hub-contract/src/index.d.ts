/**
 * The Stylistic Hub API v1 as the server publishes it. Every type here is read
 * from `openapi.d.ts`, generated from `../openapi.json`; nothing is written by hand,
 * so a plugin that assumes more than the contract says fails its type check.
 */
import type { components } from "./openapi";

type Schemas = components["schemas"];

/** `GET /status` response. */
export type HubStatus = Schemas["Status"];
/** The profile (genre) the hub analyses a text with. */
export type HubGenre = Schemas["Genre"];
/** `POST /documents/{documentId}/analyses` request body. */
export type HubAnalysisRequestBody = Schemas["AnalysisRequest"];
/** An analysis as the hub returns it from start, read and cancel. */
export type HubAnalysis = Schemas["Analysis"];
/** One analysed chunk with the suggestions the hub found in it. */
export type HubChunk = Schemas["Chunk"];
/** One suggestion as the hub issues it. */
export type HubSuggestion = Schemas["Suggestion"];
/** `POST /feedback` request body. */
export type HubFeedbackRequestBody = Schemas["FeedbackRequest"];
/** `GET` and `PUT /preferences`: the hub's copy of what the user keeps across documents. */
export type HubPreferences = Schemas["Preferences"];
/** `POST /diagnostics/apply-failures` request body. */
export type HubApplyFailureBody = Schemas["ApplyFailure"];
/** The body of a refusal (problem+json). */
export type HubProblem = Schemas["Problem"];
