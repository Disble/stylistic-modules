import type { HubApplyFailureBody, HubChunk as ContractChunk, HubGenre, HubSuggestion as ContractSuggestion } from '@stylistic/hub-contract'

/** The profile (genre) the hub analyses a text with. */
export type AnalysisProfileId = HubGenre

/** One suggestion as the hub issues it. */
export type HubSuggestion = ContractSuggestion

/** One analysed chunk with the suggestions the hub found in it. */
export type HubChunk = ContractChunk

/** `POST /diagnostics/apply-failures` request body. */
export type ApplyFailureBody = HubApplyFailureBody
