import { inquiryExcerpt, InquirySession, NO_RESULTS_FILTER } from "@stylistic/core";
import type { InquiryProgress, InquiryStep, ResultsFilterSelection } from "@stylistic/core";
import { buildDiscardToastMessage, UNDO_DISCARD_LABEL } from "@stylistic/design";
import type { ProfileStatus } from "../../domain/analysis/Analysis.types";
import type { ApplySuggestionsResult } from "../../domain/DocumentApplication.types";
import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import type { Suggestion } from "../../domain/suggestion/Suggestion.types";
import { enqueueHostTask, whenHostTasksIdle } from "../HostTaskQueue";
import {
  createSuggestionProgressSummaryModel,
  createSuggestionProgressSummaryModelFromLedger,
} from "../SuggestionProgressSummary";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
import { setTaskpaneDisableTrackChangesCtaVisible } from "../TaskpaneShellStore";
import {
  INITIAL_RESULTS_PANEL_STATE,
  RESULTS_PANEL_SESSION,
  RESULTS_PANEL_STRIP_FOLD_MS,
  RESULTS_PANEL_STRIP_VISIBLE_MS,
  RESULTS_PANEL_TOAST_DURATION_MS,
  useResultsPanelStore,
} from "./ResultsPanelStore.constants";
import {
  clearStripTimer,
  clearToastTimer,
  createCardsFromLedger,
  createInitialCards,
  getNavigationNote,
  resolveResultsPanelSuggestion,
  restoreDiscardedCards,
  shiftFailedCounts,
  showResultsPanelCards,
  updateResultsPanelCards,
} from "./ResultsPanelStore.helpers";
import {
  checkInquiryAccess,
  findInquirableCard,
  findOpenInquiry,
  findResultsPanelCard,
  isOpenableLink,
  stopInquiryPolling,
  syncOpenInquiry,
  viewInquiry,
} from "./ResultsPanelStore.inquiry.helpers";
import type {
  ResultsPanelInquiryHost,
  ResultsPanelState,
  ResultsPanelToastAction,
  RestoreResultsPanelOptions,
} from "./ResultsPanelStore.types";

/** Returns the current public results-panel snapshot. */
export function getResultsPanelState(): ResultsPanelState {
  return useResultsPanelStore.getState();
}

/** Initializes the results-panel store from one pipeline completion payload. */
export function setResultsPanelData(
  suggestions: Suggestion[],
  result: ApplySuggestionsResult,
  chunkErrors: string[],
  isSelection: boolean,
  deps: ResultsPanelDeps
): void {
  const summaryModel = createSuggestionProgressSummaryModel(suggestions, result, chunkErrors);

  showResultsPanelCards(
    { deps, isSelection, summaryModel },
    createInitialCards(suggestions, result.failedSuggestions)
  );

  setTaskpaneDisableTrackChangesCtaVisible(
    result.documentState === "ready-to-disable-track-changes"
  );
}

/**
 * Rebuilds the results panel from review-ledger entries (oldest first): the
 * entry point for showing the author's review of earlier analyses, whether the
 * task pane just reopened or a new analysis completed on top of pending ones.
 *
 * Every entry becomes the card its history implies (see `createCardsFromLedger`),
 * the summary counts them like a live panel, and resolving a restored card goes
 * through `deps` exactly as for a fresh one. The panel's scope is that of the
 * latest entry.
 */
export function restoreResultsPanel(
  entries: readonly LedgerEntry[],
  deps: ResultsPanelDeps,
  options: RestoreResultsPanelOptions = {}
): void {
  const isSelection = entries[entries.length - 1]?.isSelection ?? false;
  const summaryModel = createSuggestionProgressSummaryModelFromLedger(
    entries,
    options.chunkErrors ?? []
  );

  showResultsPanelCards(
    { deps, isSelection, review: options.review, summaryModel },
    createCardsFromLedger(entries)
  );

  if (options.disableTrackChangesCtaVisible !== undefined) {
    setTaskpaneDisableTrackChangesCtaVisible(options.disableTrackChangesCtaVisible);
  }
}

/** Clears the panel back to its initial hidden state. */
export function resetResultsPanelState(): void {
  stopInquiryPolling();
  RESULTS_PANEL_SESSION.context = { inquiries: new Map(), isSelection: false };
  clearToastTimer();
  clearStripTimer();
  useResultsPanelStore.setState(INITIAL_RESULTS_PANEL_STATE, true);
}

/** Hides the panel while preserving the last rendered card snapshot. */
export function hideResultsPanel(): void {
  dismissResultsPanelStrip();
  useResultsPanelStore.setState({ visible: false });
}

/** Shows the panel again with the cards it held, if it held any (an analysis ended without results). */
export function revealResultsPanel(): void {
  if (useResultsPanelStore.getState().cards.length > 0) {
    useResultsPanelStore.setState({ visible: true });
  }
}

/** Sets the chosen categories and states applied to the visible cards. */
export function setResultsPanelFilter(selection: ResultsFilterSelection): void {
  useResultsPanelStore.setState({ filterSelection: selection });
}

/** Clears both filter groups back to every suggestion; the open panel stays open. */
export function clearResultsPanelFilters(): void {
  useResultsPanelStore.setState({ filterSelection: NO_RESULTS_FILTER });
}

/** Opens or closes the inline filter panel; only its button calls this. */
export function toggleResultsPanelFilterPanel(): void {
  useResultsPanelStore.setState((state) => ({ filterPanelOpen: !state.filterPanelOpen }));
}

/** Toggles the feedback accordion for one card. */
export function toggleResultsPanelFeedback(cardId: string): void {
  updateResultsPanelCards((cards) =>
    cards.map((card) =>
      card.suggestion.id === cardId ? { ...card, feedbackOpen: !card.feedbackOpen } : card
    )
  );
}

/** Updates the free-text feedback comment for one card. */
export function setResultsPanelFeedbackComment(cardId: string, feedbackComment: string): void {
  updateResultsPanelCards((cards) =>
    cards.map((card) => (card.suggestion.id === cardId ? { ...card, feedbackComment } : card))
  );
}

/**
 * Shows a temporary floating notice, replacing any on screen. With an action
 * the author can answer it (for example "Deshacer") until it disappears.
 */
export function showResultsPanelToast(message: string, action?: ResultsPanelToastAction): void {
  clearToastTimer();
  RESULTS_PANEL_SESSION.toastCounter += 1;
  useResultsPanelStore.setState({
    toast: { id: RESULTS_PANEL_SESSION.toastCounter, message, ...(action ? { action } : {}) },
  });
  RESULTS_PANEL_SESSION.toastTimer = setTimeout(
    dismissResultsPanelToast,
    RESULTS_PANEL_TOAST_DURATION_MS
  );
}

/** Removes the notice on screen, if any. */
export function dismissResultsPanelToast(): void {
  clearToastTimer();
  if (useResultsPanelStore.getState().toast) {
    useResultsPanelStore.setState({ toast: undefined });
  }
}

/**
 * Shows the green summary strip above the results: how many changes were
 * marked and how the style profile stands. It folds away by itself after a few
 * seconds, and a new strip replaces the one on screen.
 */
export function showResultsPanelStrip(
  markedCount: number,
  profile: ProfileStatus | undefined
): void {
  clearStripTimer();
  RESULTS_PANEL_SESSION.stripCounter += 1;
  useResultsPanelStore.setState({
    strip: { id: RESULTS_PANEL_SESSION.stripCounter, markedCount, profile, isFolding: false },
  });
  RESULTS_PANEL_SESSION.stripTimer = setTimeout(() => {
    useResultsPanelStore.setState((state) =>
      state.strip ? { strip: { ...state.strip, isFolding: true } } : state
    );
    RESULTS_PANEL_SESSION.stripTimer = setTimeout(
      dismissResultsPanelStrip,
      RESULTS_PANEL_STRIP_FOLD_MS
    );
  }, RESULTS_PANEL_STRIP_VISIBLE_MS);
}

/** Removes the summary strip on screen, if any. */
export function dismissResultsPanelStrip(): void {
  clearStripTimer();
  if (useResultsPanelStore.getState().strip) {
    useResultsPanelStore.setState({ strip: undefined });
  }
}

/** Discards every not-applied card at once. */
export function discardResultsPanelFailures(): void {
  const failedIds: string[] = [];
  for (const card of useResultsPanelStore.getState().cards) {
    if (card.cardGroup === "failed") {
      failedIds.push(card.suggestion.id);
    }
  }
  discardResultsPanelSuggestion(...failedIds);
}

/** Handles safe navigation feedback for one suggestion card. */
export async function navigateResultsPanelSuggestion(cardId: string): Promise<void> {
  const deps = RESULTS_PANEL_SESSION.context.deps;
  const card = findResultsPanelCard(cardId);
  if (!deps || !card || card.isFailed) {
    return;
  }

  const navigationResult = await deps.navigateToText(card.suggestion);
  const navigationNote = getNavigationNote(navigationResult);

  updateResultsPanelCards((cards) =>
    cards.map((entry) => (entry.suggestion.id === cardId ? { ...entry, navigationNote } : entry))
  );
}

/** Handles an accept action while preserving legacy workflow semantics. */
export async function acceptResultsPanelSuggestion(cardId: string): Promise<void> {
  await resolveResultsPanelSuggestion(cardId, "accept");
}

/** Handles a reject action while preserving legacy workflow semantics. */
export async function rejectResultsPanelSuggestion(cardId: string): Promise<void> {
  await resolveResultsPanelSuggestion(cardId, "reject");
}

/** Asks again whether the hub takes questions, when the host starts using another hub token. */
export function refreshResultsPanelInquiries(): void {
  void checkInquiryAccess();
}

/** Opens the conversation of a card that waits for the author, where it was left; asks nothing. */
export function openResultsPanelInquiry(cardId: string): void {
  const { context } = RESULTS_PANEL_SESSION;
  const suggestion = findInquirableCard(cardId)?.suggestion;
  const host = context.deps?.inquiries as ResultsPanelInquiryHost | undefined;
  if (!suggestion || !host) {
    return;
  }
  const source = host.cardOf ? host.cardOf(cardId) : suggestion;
  if (!source) {
    return;
  }
  const readInquiry = host.readInquiry;
  const progressOf = host.inquiryProgress
    ? (progressId: string) =>
        (host.inquiryProgress as (id: string) => Promise<InquiryProgress | readonly InquiryStep[]>)(
          progressId
        )
    : undefined;
  const stopOf = host.inquiryStop
    ? (progressId: string) => host.inquiryStop!(progressId)
    : undefined;
  let session: InquirySession | undefined = context.inquiries.get(cardId);
  if (!session) {
    const availability = context.inquiryAvailability;
    session = new InquirySession(
      source,
      inquiryExcerpt(source),
      (request) => host.inquire(request),
      readInquiry ? (card) => readInquiry(card.id, card) : undefined,
      {
        progress: () => RESULTS_PANEL_SESSION.context.inquiryAvailability?.progress === true,
        alternatives: () =>
          RESULTS_PANEL_SESSION.context.inquiryAvailability?.alternatives === true,
        proposalText: () =>
          RESULTS_PANEL_SESSION.context.inquiryAvailability?.proposalText === true,
        models: availability?.models,
        defaultModel: availability?.defaultModel,
        ...(progressOf ? { progressOf } : {}),
        ...(stopOf ? { stopOf } : {}),
        onAnswered: () => {
          host.noteConsulted?.(cardId);
          updateResultsPanelCards((cards) =>
            cards.map((entry) =>
              entry.suggestion.id === cardId ? { ...entry, consulted: true } : entry
            )
          );
        },
        later: (run, ms) => {
          const timer = setTimeout(run, ms);
          return () => clearTimeout(timer);
        },
        now: () => Date.now(),
      }
    );
    const created = session;
    created.subscribe(() => syncOpenInquiry(created));
    context.inquiries.set(cardId, created);
  } else {
    session.resumePolling();
  }
  useResultsPanelStore.setState({ inquiry: viewInquiry(session) });
}

/** Keeps the author's model choice for the open card until they change it, or returns to the hub's usual one. */
export function setResultsPanelInquiryModel(model: string | undefined): void {
  const session = findOpenInquiry();
  if (!session) {
    return;
  }
  session.chooseModel(model);
  syncOpenInquiry(session);
}

/** Keeps what the author writes in the open conversation. */
export function editResultsPanelInquiry(draft: string): void {
  const session = findOpenInquiry();
  if (session) {
    session.edit(draft);
    syncOpenInquiry(session);
  }
}

/** Sends the written question. A failure leaves it in place for the author to send again. */
export async function sendResultsPanelInquiry(): Promise<void> {
  const session = findOpenInquiry();
  if (!session || !useResultsPanelStore.getState().canInquire) {
    return;
  }
  const sent = session.send(() => useResultsPanelStore.getState().canInquire);
  if (!sent) {
    return;
  }
  syncOpenInquiry(session);
  await sent;
  syncOpenInquiry(session);
}

/** Stops the waiting question at once and ignores its late reply. */
export function stopResultsPanelInquiry(): void {
  const session = findOpenInquiry();
  if (!session) {
    return;
  }
  session.stop();
  syncOpenInquiry(session);
}

/** Repeats the last failed attempt with the selected model; current access is checked first. */
export async function retryResultsPanelInquiry(): Promise<void> {
  const session = findOpenInquiry();
  if (!session || !useResultsPanelStore.getState().canInquire) {
    return;
  }
  const retried = session.retry();
  if (!retried) {
    return;
  }
  syncOpenInquiry(session);
  await retried;
  syncOpenInquiry(session);
}

/** Repeats the last question with web permission in the same thread; current access is checked first. */
export async function allowResultsPanelInquiryWeb(): Promise<void> {
  const session = findOpenInquiry();
  if (!session || !useResultsPanelStore.getState().canInquire) {
    return;
  }
  const allowed = session.allowWeb();
  if (!allowed) {
    return;
  }
  syncOpenInquiry(session);
  await allowed;
  syncOpenInquiry(session);
}

/** Hides the web prompt for the last answer; nothing is sent. */
export function declineResultsPanelInquiryWeb(): void {
  const session = findOpenInquiry();
  if (!session) {
    return;
  }
  session.declineWeb();
  syncOpenInquiry(session);
}

/** Opens one source's original page through the host, only for http and https addresses. */
export function openResultsPanelSource(url: string): void {
  if (isOpenableLink(url)) {
    RESULTS_PANEL_SESSION.context.deps?.inquiries?.openExternal?.(url);
  }
}

/** Leaves the open conversation and says which card the author goes back to. */
export function closeResultsPanelInquiry(): void {
  findOpenInquiry()?.pausePolling();
  useResultsPanelStore.setState(({ inquiry }) => ({
    inquiry: undefined,
    inquiryReturnCardId: inquiry?.card.id,
  }));
}

/** The author is back on the card, so nothing else takes the focus. */
export function clearResultsPanelInquiryReturn(): void {
  useResultsPanelStore.setState({ inquiryReturnCardId: undefined });
}

/**
 * Resolves once every queued Accept/Reject has settled. Actions that also touch
 * Word (analysis, cleanup, disabling Track Changes, clearing the review memory)
 * await it first, so Word sees host operations in the order the author clicked.
 */
export function whenResultsPanelResolutionsIdle(): Promise<void> {
  return whenHostTasksIdle();
}

/**
 * Queues host work that must reach Word before any later click, on the same
 * serial queue as Accept/Reject (for example, inserting an apply batch's
 * comments right after the results are shown).
 */
export function queueResultsPanelWordTask(task: () => Promise<void>): Promise<void> {
  return enqueueHostTask(task);
}

/**
 * Discards not-applied cards: gone from the list and the review memory, with one
 * toast that can undo it for a few seconds.
 * @param cardIds Ids of the cards to discard; only not-applied (failed) cards are removed.
 */
export function discardResultsPanelSuggestion(...cardIds: readonly string[]): void {
  const wanted = new Set(cardIds);
  const cardsBefore = useResultsPanelStore.getState().cards;
  const discarded = cardsBefore.filter(
    (card) => wanted.has(card.suggestion.id) && card.cardGroup === "failed"
  );
  if (discarded.length === 0) {
    return;
  }

  const panel = RESULTS_PANEL_SESSION.context;
  const deps = panel.deps;
  const removing = new Set(discarded.map((card) => card.suggestion.id));
  const removed = (deps?.discardSuggestions([...removing]) ?? Promise.resolve([])).catch(() => []);
  if (panel.summaryModel) {
    shiftFailedCounts(panel.summaryModel, discarded, -1);
  }
  updateResultsPanelCards((cards) => cards.filter((card) => !removing.has(card.suggestion.id)));

  let undone = false;
  showResultsPanelToast(buildDiscardToastMessage(discarded.length), {
    label: UNDO_DISCARD_LABEL,
    run: () => {
      // The panel was replaced meanwhile: these cards belong to a review that no longer shows.
      if (undone || RESULTS_PANEL_SESSION.context !== panel) {
        return;
      }
      undone = true;
      if (panel.summaryModel) {
        shiftFailedCounts(panel.summaryModel, discarded, 1);
      }
      updateResultsPanelCards((cards) =>
        restoreDiscardedCards(
          cards,
          discarded,
          cardsBefore.map((card) => card.suggestion.id)
        )
      );
      dismissResultsPanelToast();
      void removed.then((entries) => deps?.reinstateSuggestions(entries)).catch(() => undefined);
    },
  });
}
