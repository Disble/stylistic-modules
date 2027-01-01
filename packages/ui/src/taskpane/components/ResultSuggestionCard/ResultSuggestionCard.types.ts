import type { InquiryEntryActions } from "../InquiryEntry";
import type { ResultsPanelCardState } from "../../ResultsPanelStore";
import type { useResultSuggestionCardStyles } from "./ResultSuggestionCard.styles";

/** Visual state used to tint one rendered suggestion card. */
export type CardVisualState = "pending" | "accepted" | "rejected" | "failed" | "not-found";

/** Accent slug used to color the category pill. */
export type CategoryAccent = "grammar" | "spelling" | "punctuation" | "style" | "neutral";

/** Griffel style hook return type consumed by card helper resolvers. */
export type ResultSuggestionCardStyles = ReturnType<typeof useResultSuggestionCardStyles>;

/** One class slot name of the card style hook. */
type ResultSuggestionCardStyleSlot = keyof ResultSuggestionCardStyles;

/** Table from each card visual state to the style slot that tints it; null means no class. */
export type CardStateClassSlots = Readonly<
  Record<CardVisualState, ResultSuggestionCardStyleSlot | null>
>;

/** Actions that change a pending proposal from the card. */
export type ResultSuggestionCardUpdateActions = Readonly<{
  onCancel: (cardId: string) => void;
  onEdit: (cardId: string) => void;
  onRestore: (cardId: string) => void;
  onSave: (cardId: string) => void;
  onTextChange: (cardId: string, text: string) => void;
}>;

/** Props required to render one suggestion card in the results panel. */
export type ResultSuggestionCardProps = Readonly<{
  card: ResultsPanelCardState;
  /** The inquiry entry; left out while the hub takes no questions. */
  inquiry?: InquiryEntryActions;
  /** Proposal update actions; left out when the host cannot change pending proposals. */
  update?: ResultSuggestionCardUpdateActions;
  onAccept: (cardId: string) => Promise<void>;
  onDiscard: (cardId: string) => void;
  onFeedbackCommentChange: (cardId: string, feedbackComment: string) => void;
  onNavigate: (cardId: string) => Promise<void>;
  onReject: (cardId: string) => Promise<void>;
  onToggleFeedback: (cardId: string) => void;
}>;

/** Griffel class slots consumed by the result suggestion card. */
export type ResultSuggestionCardClasses = Readonly<
  Record<
    | "root"
    | "body"
    | "card"
    | "stateStripe"
    | "badgeRow"
    | "categoryPill"
    | "severityIndicator"
    | "severityDot"
    | "severityLabel"
    | "statusIcon"
    | "diff"
    | "original"
    | "suggested"
    | "justification"
    | "clickableArea"
    | "failureLabel"
    | "failureDetail"
    | "note"
    | "footer"
    | "actions"
    | "feedbackTextarea"
    | "changed"
    | "changedButton"
    | "small"
    | "field"
    | "fieldLabel"
    | "fieldInput"
    | "editActions"
    | "saveButton"
    | "cancelButton"
    | "more"
    | "moreButton"
    | "updateError"
    | "sr",
    string
  >
>;

/** Text slots the card shows or announces, all plain strings. */
type ResultSuggestionCardLabels = Readonly<
  Record<
    | "severityLabel"
    | "acceptLabel"
    | "rejectLabel"
    | "acceptAriaLabel"
    | "rejectAriaLabel"
    | "feedbackToggleAriaLabel",
    string
  >
>;

/** View model consumed by the result suggestion card component. */
export type ResultSuggestionCardViewModel = ResultSuggestionCardLabels &
  Readonly<{
    classes: ResultSuggestionCardClasses;
    isCommentOnly: boolean;
    showDiff: boolean;
    showSeverity: boolean;
    cardVisualState: CardVisualState;
    categoryAccent: CategoryAccent;
  }>;
