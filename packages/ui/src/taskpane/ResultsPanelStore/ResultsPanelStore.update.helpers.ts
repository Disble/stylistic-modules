import type { ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import { enqueueHostTask } from "../HostTaskQueue";
import {
  SUGGESTION_UPDATE_COPY,
  RESULTS_PANEL_SESSION,
  useResultsPanelStore,
} from "./ResultsPanelStore.constants";
import {
  findOpenInquiry,
  findResultsPanelCard,
  isAwaitingAuthor,
  syncOpenInquiry,
} from "./ResultsPanelStore.inquiry.helpers";
import type { ResultsPanelCardState } from "./ResultsPanelStore.types";

/** The card copy a change may write before it is stored again as read-only. */
type MutableCard = { -readonly [K in keyof ResultsPanelCardState]: ResultsPanelCardState[K] };

/** Whether a card may change its pending proposal with the host it has now. */
function canEditCard(card: ResultsPanelCardState | undefined): card is ResultsPanelCardState {
  return (
    card !== undefined &&
    RESULTS_PANEL_SESSION.context.deps?.updateSuggestion !== undefined &&
    isAwaitingAuthor(card) &&
    card.state === "pending" &&
    card.suggestion.type === "track-change"
  );
}

/** Changes one card in place, letting the change keep or delete its optional fields. */
function changeCard(cardId: string, change: (card: MutableCard) => void): void {
  useResultsPanelStore.setState((state) => ({
    cards: state.cards.map((card) => {
      if (card.suggestion.id !== cardId) {
        return card;
      }
      const copy = { ...card } as MutableCard;
      change(copy);
      return copy;
    }),
  }));
}

/** Keeps the conversation of a card showing the proposal its suggestion has now. */
function syncProposal(cardId: string): void {
  const card = findResultsPanelCard(cardId);
  if (!card || typeof card.suggestion.suggestedText !== "string") {
    return;
  }
  const session = RESULTS_PANEL_SESSION.context.inquiries.get(cardId);
  if (!session) {
    return;
  }
  session.setProposal(card.suggestion.suggestedText);
  if (findOpenInquiry() === session) {
    syncOpenInquiry(session);
  }
}

/** Opens the proposal field of one eligible card, replacing what it held. */
function openEditor(cardId: string, text: string, origin: ProposalOrigin): void {
  const card = findResultsPanelCard(cardId);
  if (!canEditCard(card) || card.editOpen === true || card.isUpdating === true) {
    return;
  }
  changeCard(cardId, (copy) => {
    copy.editOpen = true;
    copy.editText = text;
    copy.editOrigin = origin;
    delete copy.updateProblem;
    delete copy.updateAnnouncement;
  });
}

/** Opens the field with the proposal the card has now, as an author edit. */
export function editResultsPanelSuggestion(cardId: string): void {
  const card = findResultsPanelCard(cardId);
  if (!canEditCard(card) || card.editOpen === true || card.isUpdating === true) {
    return;
  }
  openEditor(cardId, card.suggestion.suggestedText ?? "", card.origin ?? "author");
}

/** Closes the open inquiry and opens the card's field with the chosen alternative. */
export function useResultsPanelAlternative(cardId: string, text: string): void {
  const card = findResultsPanelCard(cardId);
  if (!canEditCard(card) || card.editOpen === true || card.isUpdating === true) {
    return;
  }
  findOpenInquiry()?.pausePolling();
  useResultsPanelStore.setState({ inquiry: undefined, inquiryReturnCardId: undefined });
  openEditor(cardId, text, "alternative");
}

/** Keeps what the author types in the proposal field. */
export function setResultsPanelSuggestionDraft(cardId: string, text: string): void {
  const card = findResultsPanelCard(cardId);
  if (!card || card.editOpen !== true || card.isUpdating === true) {
    return;
  }
  changeCard(cardId, (copy) => {
    copy.editText = text;
  });
}

/** Closes the field without changing the proposal and says so. */
export function cancelResultsPanelSuggestionEdit(cardId: string): void {
  const card = findResultsPanelCard(cardId);
  if (!card || card.editOpen !== true || card.isUpdating === true) {
    return;
  }
  changeCard(cardId, (copy) => {
    copy.editOpen = false;
    delete copy.editText;
    delete copy.editOrigin;
    delete copy.updateProblem;
    copy.updateAnnouncement = SUGGESTION_UPDATE_COPY.cancelled;
    copy.editFocus = (copy.editFocus ?? 0) + 1;
  });
}

/** Records the pending proposal of an update that changed it, keeping the initial one on first change. */
function applyProposal(card: MutableCard, from: string, to: string, origin: ProposalOrigin): void {
  const initial = card.initialText !== undefined ? card.initialText : from;
  if (to === initial) {
    delete card.initialText;
    delete card.origin;
    return;
  }
  card.initialText = initial;
  card.origin = origin;
}

/** Applies the text the document carried on a conflict when it is a known proposal. */
function applyConflictText(
  card: MutableCard,
  from: string,
  to: string,
  origin: ProposalOrigin,
  text: string
): boolean {
  if (card.initialText !== undefined && text === card.initialText) {
    card.suggestion = { ...card.suggestion, suggestedText: text };
    delete card.initialText;
    delete card.origin;
    return true;
  }
  if (text === to) {
    card.suggestion = { ...card.suggestion, suggestedText: text };
    applyProposal(card, from, to, origin);
    return true;
  }
  if (text === from) {
    return false;
  }
  return false;
}

/** Applies the host outcome to the card, keeping or closing the field as the spec says. */
function applyOutcome(
  cardId: string,
  from: string,
  to: string,
  origin: ProposalOrigin,
  kind: "save" | "restore",
  outcome: UpdateOutcome
): void {
  let proposalChanged = false;
  changeCard(cardId, (copy) => {
    copy.isUpdating = false;
    if (outcome.status === "updated") {
      copy.suggestion = { ...copy.suggestion, suggestedText: to };
      applyProposal(copy, from, to, origin);
      copy.editOpen = false;
      delete copy.editText;
      delete copy.editOrigin;
      delete copy.updateProblem;
      copy.updateAnnouncement =
        kind === "restore" ? SUGGESTION_UPDATE_COPY.restored : SUGGESTION_UPDATE_COPY.saved;
      copy.editFocus = (copy.editFocus ?? 0) + 1;
      proposalChanged = true;
      return;
    }
    copy.updateProblem = outcome.status === "conflict" ? "conflict" : "failed";
    delete copy.updateAnnouncement;
    if (outcome.status === "conflict" && typeof outcome.text === "string") {
      proposalChanged = applyConflictText(copy, from, to, origin, outcome.text);
    }
    if (kind === "restore") {
      copy.editFocus = (copy.editFocus ?? 0) + 1;
    }
  });
  if (proposalChanged) {
    syncProposal(cardId);
  }
}

/** Queues one update behind accept and reject; double clicks and blank text do nothing. */
function requestUpdate(cardId: string, kind: "save" | "restore"): Promise<void> {
  const updateSuggestion = RESULTS_PANEL_SESSION.context.deps?.updateSuggestion;
  const card = findResultsPanelCard(cardId);
  if (
    !updateSuggestion ||
    !canEditCard(card) ||
    card.isResolving === true ||
    card.isUpdating === true
  ) {
    return Promise.resolve();
  }
  const from = card.suggestion.suggestedText ?? "";
  const to = kind === "restore" ? card.initialText : (card.editText ?? "");
  if (to === undefined || (kind === "save" && to.trim().length === 0)) {
    return Promise.resolve();
  }
  if (kind === "save" && to === from) {
    changeCard(cardId, (copy) => {
      copy.editOpen = false;
      delete copy.editText;
      delete copy.editOrigin;
      delete copy.updateProblem;
      copy.editFocus = (copy.editFocus ?? 0) + 1;
    });
    return Promise.resolve();
  }
  const origin: ProposalOrigin = kind === "restore" ? "author" : (card.editOrigin ?? "author");
  const panel = RESULTS_PANEL_SESSION.context;
  const target = card.suggestion;
  changeCard(cardId, (copy) => {
    copy.isUpdating = true;
    delete copy.updateProblem;
    delete copy.updateAnnouncement;
  });
  return enqueueHostTask(async () => {
    if (RESULTS_PANEL_SESSION.context !== panel || !RESULTS_PANEL_SESSION.context.deps) {
      return;
    }
    let outcome: UpdateOutcome;
    try {
      outcome = await updateSuggestion(target, to, origin);
    } catch {
      outcome = { status: "failed" };
    }
    if (RESULTS_PANEL_SESSION.context !== panel) {
      return;
    }
    applyOutcome(cardId, from, to, origin, kind, outcome);
  });
}

/** Saves the field's text as the pending proposal, without resolving the card. */
export function saveResultsPanelSuggestion(cardId: string): Promise<void> {
  return requestUpdate(cardId, "save");
}

/** Restores the initial proposal through the same queued operation. */
export function restoreResultsPanelSuggestion(cardId: string): Promise<void> {
  return requestUpdate(cardId, "restore");
}

/** Applies the existing update-conflict path to a resolution conflict, adopting only a known proposal. */
export function applyResolutionConflict(cardId: string, text: string | undefined): void {
  let proposalChanged = false;
  changeCard(cardId, (copy) => {
    copy.isUpdating = false;
    copy.updateProblem = "conflict";
    delete copy.updateAnnouncement;
    if (typeof text === "string") {
      const before = copy.suggestion.suggestedText;
      const from = before ?? "";
      applyConflictText(copy, from, from, copy.origin ?? "author", text);
      proposalChanged = copy.suggestion.suggestedText !== before;
    }
  });
  if (proposalChanged) {
    syncProposal(cardId);
  }
}
