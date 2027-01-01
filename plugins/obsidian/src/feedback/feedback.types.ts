import type { ProposalOrigin } from '@stylistic/core'

/** Tells the hub what the author did with a suggestion; never throws and never waits. */
export type SendFeedback = (suggestionId: string, action: 'accept' | 'reject', comment: string | undefined, proposal?: { text: string; origin: ProposalOrigin }, consulted?: true) => void
