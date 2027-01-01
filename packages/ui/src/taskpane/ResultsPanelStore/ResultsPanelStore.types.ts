import type {
  InquiryAvailability,
  InquiryCard,
  InquiryDocument,
  ProposalOrigin,
  InquiryAttempt,
  InquiryModelOption,
  InquiryProgress,
  InquirySession,
  InquiryStep,
  InquiryTurn,
  ResultsFilterSelection,
} from "@stylistic/core";
import type { ProfileStatus } from "../../domain/analysis/Analysis.types";
import type { SuggestionApplicationFailure } from "../../domain/DocumentApplication.types";
import type { Suggestion, SuggestionState } from "../../domain/suggestion/Suggestion.types";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
import type { SuggestionProgressSummaryModel } from "../SuggestionProgressSummary";

/** High-level lifecycle group used to order result cards. */
export type ResultsCardGroup = "active" | "processed" | "failed";

/** Presentation state for one rendered suggestion card. */
export type ResultsPanelCardState = Readonly<{
  cardGroup: ResultsCardGroup;
  /** The proposal before the first change, while the current one differs from it. */
  initialText?: string;
  /** Where the saved proposal came from, when it is not the initial one. */
  origin?: ProposalOrigin;
  /** Whether the card shows the proposal field. */
  editOpen?: boolean;
  /** Text in the proposal field while it is open. */
  editText?: string;
  /** Origin that saving the field will report. */
  editOrigin?: ProposalOrigin;
  /** Whether an update is queued or running. */
  isUpdating?: boolean;
  /** Whether the suggestion was asked about, kept only as data for metrics. */
  consulted?: true;
  /** What the last update ended in when it did not change the proposal. */
  updateProblem?: "failed";
  /** Polite announcement of the last proposal action. */
  updateAnnouncement?: string;
  /** Changes each time the focus has to return to Editar. */
  editFocus?: number;
  feedbackComment: string;
  feedbackOpen: boolean;
  failure?: SuggestionApplicationFailure;
  hideActions: boolean;
  isFailed: boolean;
  isNotFoundFailure: boolean;
  isResolving: boolean;
  navigationNote?: string;
  resolutionNote?: string;
  state: SuggestionState;
  suggestion: Suggestion;
}>;

/** A button on a toast, such as "Deshacer". */
export type ResultsPanelToastAction = Readonly<{
  label: string;
  run: () => void;
}>;

/** A temporary floating notice. A new `id` is a new notice, even with the same text. */
type ResultsPanelToast = Readonly<{
  id: number;
  message: string;
  action?: ResultsPanelToastAction;
}>;

/** The green strip that says how many changes were marked; it leaves by itself. */
type ResultsPanelStrip = Readonly<{
  /** A new `id` is a new strip, even with the same counts. */
  id: number;
  /** How many suggestions the document marked. */
  markedCount: number;
  /** Status of the style-profile update, when the hub reported it. */
  profile: ProfileStatus | undefined;
  /** Whether the strip is folding away, just before it is removed. */
  isFolding: boolean;
}>;

/** One answered turn of the conversation with its stable id. */
export type ResultsPanelInquiryTurn = InquiryTurn & { id: number };

/** One item of the conversation: an answered turn or an interrupted attempt. */
export type ResultsPanelHistoryItem =
  | { kind: "turn"; id: number; turn: ResultsPanelInquiryTurn }
  | { kind: "attempt"; id: number; attempt: InquiryAttempt };

/** The conversation on screen: what its session held after the last change. */
export type ResultsPanelInquiry = Readonly<
  Pick<InquirySession, "card" | "draft" | "pending"> & {
    /** The card as the conversation captured it, before any update. */
    initialCard: InquiryCard;
    canSend: boolean;
    /** Whether the last answer suggested the web and current access still allows asking. */
    canAllowWeb: boolean;
    /** The pending answer repeats the last question because the author allowed the web. */
    pendingWeb: boolean;
    /** The question of the pending attempt, empty when it repeats the last one with web permission. */
    pendingQuestion: string;
    /** The plain text written so far by the pending answer. */
    pendingPartial: string;
    /** The surrounding text sent with the card, for the detail of a read_card step. */
    surrounding: Readonly<{ before: string; after: string }>;
    /** The live steps of the waiting question, as the last poll gave them. */
    pendingSteps: readonly InquiryStep[];
    /** When `pendingSteps` arrived, in milliseconds; zero before the first poll. */
    pendingStepsAt: number;
    /** The models the hub offers, the usual one first and marked. */
    models: readonly InquiryModelOption[];
    /** The model chosen for this card, or the hub's usual one. */
    selectedModel?: string;
    /** The answered questions in order; an `id` stays with its exchange as more are added. */
    turns: readonly ResultsPanelInquiryTurn[];
    /** Turns and interrupted attempts in the order they happened. */
    history: readonly ResultsPanelHistoryItem[];
  }
>;

/** The inquiry capabilities of a host, including the reads the newest hubs announced. */
export type ResultsPanelInquiryHost = NonNullable<ResultsPanelDeps["inquiries"]> & {
  readInquiry?: (
    cardId: string,
    card: InquiryCard
  ) => InquiryDocument | Promise<InquiryDocument | undefined> | undefined;
  inquiryAvailability?: () => Promise<InquiryAvailability>;
  inquiryProgress?: (progressId: string) => Promise<InquiryProgress | readonly InquiryStep[]>;
  inquiryStop?: (progressId: string) => Promise<void>;
  noteConsulted?: (cardId: string) => void;
};

/** Root Zustand state for the taskpane results panel. */
export type ResultsPanelState = Readonly<{
  /** Whether the inline filter panel is open; only its button closes it. */
  filterPanelOpen: boolean;
  /** The chosen categories and states; no choice in a group means all of it. */
  filterSelection: ResultsFilterSelection;
  /** Whether the hub takes questions from this module; false until it says so. */
  canInquire: boolean;
  /** Whether the host lets the card change a pending proposal. */
  canUpdate: boolean;
  /** Which review the cards belong to, when the host names it. */
  review?: string;
  cards: readonly ResultsPanelCardState[];
  /** The conversation that fills the pane, while one is open. */
  inquiry?: ResultsPanelInquiry;
  /** The card whose conversation was just closed, until its entry takes the focus back. */
  inquiryReturnCardId?: string;
  summaryText: string;
  toast?: ResultsPanelToast;
  strip?: ResultsPanelStrip;
  visible: boolean;
}>;

/** Private dependencies and summary model used by panel actions. */
export type ResultsPanelContext = {
  deps?: ResultsPanelDeps;
  isSelection: boolean;
  /** Which review the cards belong to, for a host whose pane follows several documents. */
  review?: string;
  /** The conversations of the cards the author asked about, by card id. */
  inquiries: Map<string, InquirySession>;
  /** The latest check of whether the hub takes questions; the answer of any other is ignored. */
  inquiryCheck?: Promise<InquiryAvailability>;
  /** What the hub announced about progress and models for this panel. */
  inquiryAvailability?: InquiryAvailability;
  summaryModel?: SuggestionProgressSummaryModel;
};

/** Mutable bookkeeping shared by the panel actions. */
export type ResultsPanelSession = {
  /** Dependencies and summary of the review currently shown. */
  context: ResultsPanelContext;
  /** Timer that dismisses the toast on screen, if any. */
  toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counter that gives each toast a distinct id. */
  toastCounter: number;
  /** Timer that folds, then removes, the summary strip on screen, if any. */
  stripTimer: ReturnType<typeof setTimeout> | undefined;
  /** Timer that asks the hub again when it had no answer, if one is pending. */
  inquiryRetryTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counter that gives each summary strip a distinct id. */
  stripCounter: number;
};

/** Optional extras when the panel is rebuilt from review-ledger entries. */
export type RestoreResultsPanelOptions = Readonly<{
  /** Chunk-level analysis errors to mention in the summary. */
  chunkErrors?: readonly string[];
  /** Shows the "disable Track Changes" CTA; left untouched when omitted. */
  disableTrackChangesCtaVisible?: boolean;
  /** Which review the entries belong to; drawing the same one again keeps its conversations. */
  review?: string;
}>;

/** Where a card was when the author clicked, so an unconfirmed resolution can put it back. */
export type ResolutionOrigin = Readonly<{
  /** The panel context at click time; a different one means the panel was replaced. */
  panel: ResultsPanelContext;
  previousGroup: ResultsCardGroup;
  /** The cards that followed it at click time, nearest first. */
  followerIds: readonly string[];
}>;
