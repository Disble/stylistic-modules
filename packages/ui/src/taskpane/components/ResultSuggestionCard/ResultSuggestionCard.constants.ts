import { PARAGRAPH_CHANGED_MESSAGE, STATUS_ICON_LABELS } from "@stylistic/design";
import type { SuggestionApplicationFailureReason } from "../../../domain/DocumentApplication.types";
import type { CardStateClassSlots, CardVisualState } from "./ResultSuggestionCard.types";

/** Accessible label used for each rendered card status icon. */
export const STATUS_ICON_LABEL: Record<CardVisualState, string | null> = {
  pending: null,
  accepted: STATUS_ICON_LABELS.accepted,
  rejected: STATUS_ICON_LABELS.rejected,
  failed: STATUS_ICON_LABELS.failed,
  "not-found": STATUS_ICON_LABELS.notFound,
};

/** Regex used to normalize accents before resolving category slugs. */
export const RESULT_SUGGESTION_CARD_DIACRITIC_PATTERN = /[̀-ͯ]/g;

/** What the card tells the user for each failure reason the addressing step reports. */
export const FAILURE_REASON_TEXT: Partial<Record<SuggestionApplicationFailureReason, string>> = {
  "paragraph-changed": PARAGRAPH_CHANGED_MESSAGE,
  conflict: "En conflicto con otra sugerencia del mismo texto.",
  ambiguous: "El texto aparece varias veces en el párrafo.",
  "unsupported-paragraph-edit": "Los cambios entre párrafos aún no se pueden aplicar.",
};

/** The note under the feedback field. */
export const FEEDBACK_HINT = "No cambia la propuesta ni abre una consulta.";

/** Style slot that tints the outer card for each visual state. */
export const CARD_STATE_CLASS_SLOTS: CardStateClassSlots = {
  pending: "cardStatePending",
  accepted: "cardStateAccepted",
  rejected: "cardStateRejected",
  failed: "cardStateFailed",
  "not-found": "cardStateNotFound",
};

/** Style slot that colors the left stripe for each visual state. */
export const STRIPE_CLASS_SLOTS: CardStateClassSlots = {
  pending: "stripePending",
  accepted: "stripeAccepted",
  rejected: "stripeRejected",
  failed: "stripeFailed",
  "not-found": "stripeNotFound",
};

/** Style slot that colors the status icon for each visual state; pending shows no icon. */
export const STATUS_ICON_CLASS_SLOTS: CardStateClassSlots = {
  pending: null,
  accepted: "statusIconAccepted",
  rejected: "statusIconRejected",
  failed: "statusIconFailed",
  "not-found": "statusIconNotFound",
};

/** Fields whose focus was already placed, so a re-render does not move the caret again. */
export const focusedFields = new WeakSet<object>();

/** Last focus token applied to each Editar button, so only a new request takes the focus. */
export const focusedEditButtons = new WeakMap<object, number>();
