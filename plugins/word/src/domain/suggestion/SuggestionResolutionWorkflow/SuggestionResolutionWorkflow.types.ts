import type { ProposalOrigin } from "@stylistic/core";
import type { FeedbackPayload } from "@stylistic/ui";

/** Proposal reported with feedback when it is no longer the initial one. */
export type FeedbackProposal = { text: string; origin: ProposalOrigin };

/** Reads the stored entry's proposal when it differs from the initial one. */
export type ProposalOf = (suggestionId: string) => Promise<FeedbackProposal | undefined>;

/** Feedback payload that may carry the final proposal. */
export type FeedbackPayloadWithProposal = FeedbackPayload & { proposal?: FeedbackProposal };
