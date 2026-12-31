import type {
  AskInquiry,
  InquiryAvailability,
  InquiryCard,
  InquiryProgress,
  InquiryStep,
  ProposalOrigin,
  UpdateOutcome,
} from "@stylistic/core";
import type { DiscardedLedgerEntry } from "../../domain/review/ReviewLedger";
import type {
  Suggestion,
  SuggestionNavigationResult,
} from "../../domain/suggestion/Suggestion.types";
import type { SuggestionResolutionMediatorResult } from "../../domain/suggestion/SuggestionResolutionWorkflow";

/** What a host needs to let the author ask about a pending card without resolving it. */
export type ResultsPanelInquiries = {
  /** Whether the hub takes questions from this module now; asking it spends no model call. */
  canInquire: () => Promise<boolean>;
  inquire: AskInquiry;
  /** The host's own card, when it holds more than the suggestion shows; undefined when it is gone. */
  cardOf?: (cardId: string) => (InquiryCard & { proposed?: string }) | undefined;
  /** Opens an http or https link in the system browser from the host's own window. */
  openExternal?: (url: string) => void;
  /** What the hub announced about access and its newer capabilities. */
  inquiryAvailability?: () => Promise<InquiryAvailability>;
  inquiryProgress?: (progressId: string) => Promise<InquiryProgress | readonly InquiryStep[]>;
  inquiryStop?: (progressId: string) => Promise<void>;
  /** Records once that a question about the suggestion was answered; only data for metrics. */
  noteConsulted?: (cardId: string) => void;
};

/** Business-layer capabilities needed to render and interact with cards. */
export type ResultsPanelDeps = {
  navigateToText: (target: Suggestion) => Promise<SuggestionNavigationResult>;
  acceptSuggestion: (
    suggestion: Suggestion,
    comment?: string
  ) => Promise<SuggestionResolutionMediatorResult>;
  rejectSuggestion: (
    suggestion: Suggestion,
    comment?: string
  ) => Promise<SuggestionResolutionMediatorResult>;
  /** Removes discarded not-applied suggestions from the review memory; resolves with what was removed. */
  discardSuggestions: (
    suggestionIds: readonly string[]
  ) => Promise<readonly DiscardedLedgerEntry[]>;
  /** Puts back what `discardSuggestions` removed, unchanged, when the author undoes the discard. */
  reinstateSuggestions: (discarded: readonly DiscardedLedgerEntry[]) => Promise<void>;
  /** Questions about a pending card; a host without them never offers the entry. */
  inquiries?: ResultsPanelInquiries;
  /** Changes a pending suggestion's proposal without resolving it; without it there are no update buttons. */
  updateSuggestion?: (
    target: Suggestion,
    text: string,
    origin: ProposalOrigin
  ) => Promise<UpdateOutcome>;
};
