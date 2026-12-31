import type { InquiryAvailability, InquirySession } from "@stylistic/core";
import {
  RESULTS_PANEL_INQUIRY_RETRY_MS,
  RESULTS_PANEL_SESSION,
  useResultsPanelStore,
} from "./ResultsPanelStore.constants";
import type {
  ResultsPanelCardState,
  ResultsPanelHistoryItem,
  ResultsPanelInquiry,
  ResultsPanelInquiryHost,
  ResultsPanelInquiryTurn,
} from "./ResultsPanelStore.types";

/** Whether the card still waits for the author's decision. */
export function isAwaitingAuthor(card: ResultsPanelCardState): boolean {
  return !card.hideActions && !card.isResolving;
}

/** Finds one card of the panel by suggestion id. */
export function findResultsPanelCard(cardId: string): ResultsPanelCardState | undefined {
  return useResultsPanelStore.getState().cards.find((card) => card.suggestion.id === cardId);
}

/** Cancels the pending check of whether the hub takes questions. */
function clearInquiryRetryTimer(): void {
  if (RESULTS_PANEL_SESSION.inquiryRetryTimer !== undefined) {
    clearTimeout(RESULTS_PANEL_SESSION.inquiryRetryTimer);
    RESULTS_PANEL_SESSION.inquiryRetryTimer = undefined;
  }
}

/** Stops polling the live steps of every conversation without touching the access chain. */
function stopInquirySessions(): void {
  RESULTS_PANEL_SESSION.context.inquiries.forEach((session) => {
    session.stopPolling();
  });
}

/** Stops polling the live steps of every conversation and leaves no access retry behind. */
export function stopInquiryPolling(): void {
  clearInquiryRetryTimer();
  RESULTS_PANEL_SESSION.context.inquiryCheck = undefined;
  stopInquirySessions();
}

/** Asks again in five seconds, unless another check or another review replaced this one. */
function scheduleInquiryRetry(check: Promise<InquiryAvailability>): void {
  clearInquiryRetryTimer();
  if (useResultsPanelStore.getState().cards.length === 0) {
    return;
  }
  RESULTS_PANEL_SESSION.inquiryRetryTimer = setTimeout(() => {
    RESULTS_PANEL_SESSION.inquiryRetryTimer = undefined;
    if (RESULTS_PANEL_SESSION.context.inquiryCheck !== check) {
      return;
    }
    void checkInquiryAccess();
  }, RESULTS_PANEL_INQUIRY_RETRY_MS);
}

/** Records whether the hub takes questions and brings the open conversation in line, never sending by itself. */
function publishInquiryAccess(isAvailable: boolean): void {
  useResultsPanelStore.setState({ canInquire: isAvailable });
  const session = findOpenInquiry();
  if (session) {
    syncOpenInquiry(session);
  }
}

/** Reads what the hub announces about access, progress and models, with an older hub answering only access. */
function readInquiryAvailability(
  host: ResultsPanelInquiryHost | undefined
): Promise<InquiryAvailability> | undefined {
  if (!host) {
    return undefined;
  }
  if (host.inquiryAvailability) {
    return host.inquiryAvailability();
  }
  return host
    .canInquire()
    .then((available) => ({ available: available === true, progress: false }));
}

/** Offers questions only once the hub the host uses now says it takes them. */
export async function checkInquiryAccess(): Promise<void> {
  clearInquiryRetryTimer();
  const { context } = RESULTS_PANEL_SESSION;
  const host = context.deps?.inquiries as ResultsPanelInquiryHost | undefined;
  const check = readInquiryAvailability(host);
  context.inquiryCheck = check;
  publishInquiryAccess(false);
  if (!check) {
    return;
  }
  let availability: InquiryAvailability;
  try {
    availability = await check;
  } catch {
    if (RESULTS_PANEL_SESSION.context.inquiryCheck !== check) {
      return;
    }
    RESULTS_PANEL_SESSION.context.inquiryAvailability = undefined;
    publishInquiryAccess(false);
    stopInquirySessions();
    scheduleInquiryRetry(check);
    return;
  }
  if (RESULTS_PANEL_SESSION.context.inquiryCheck !== check) {
    return;
  }
  if (availability.available === true) {
    RESULTS_PANEL_SESSION.context.inquiryAvailability = availability;
    publishInquiryAccess(true);
    findOpenInquiry()?.resumePolling();
    return;
  }
  RESULTS_PANEL_SESSION.context.inquiryAvailability = undefined;
  publishInquiryAccess(false);
  stopInquirySessions();
}

/** Finds the card the author can ask about now, or undefined when questions are not offered for it. */
export function findInquirableCard(cardId: string): ResultsPanelCardState | undefined {
  const card = findResultsPanelCard(cardId);
  return useResultsPanelStore.getState().canInquire && card && isAwaitingAuthor(card)
    ? card
    : undefined;
}

/** The session behind the conversation on screen, if one is open. */
export function findOpenInquiry(): InquirySession | undefined {
  const { inquiry } = useResultsPanelStore.getState();
  return inquiry && RESULTS_PANEL_SESSION.context.inquiries.get(inquiry.card.id);
}

/** Copies what a session holds, so the pane sees each change as a new value. */
export function viewInquiry(session: InquirySession): ResultsPanelInquiry {
  const { card, draft, pending } = session;
  const turns: ResultsPanelInquiryTurn[] = [];
  const history: ResultsPanelHistoryItem[] = [];
  for (const item of session.history) {
    if (item.kind === "turn") {
      const turn = { ...item.turn, id: item.id };
      turns.push(turn);
      history.push({ kind: "turn", id: item.id, turn });
    } else {
      history.push({
        kind: "attempt",
        id: item.id,
        attempt: { ...item.attempt, steps: item.attempt.steps.slice() },
      });
    }
  }
  // A revoked or undecided hub answers no question, whatever the session itself would allow.
  const canInquire = useResultsPanelStore.getState().canInquire;
  const canSend = session.canSend && canInquire;
  const canAllowWeb = session.canAllowWeb && canInquire;
  const pendingWeb = session.pendingWeb;
  const surrounding = session.surrounding;
  const models = session.modelOptions.map((model) => ({ ...model }));
  return {
    card: session.currentCard,
    initialCard: card,
    draft,
    pending,
    pendingQuestion: session.pendingQuestion,
    pendingPartial: session.pendingPartial,
    canSend,
    canAllowWeb,
    pendingWeb,
    surrounding: { before: surrounding.before, after: surrounding.after },
    pendingSteps: session.pendingSteps.slice(),
    pendingStepsAt: session.pendingStepsAt,
    models,
    ...(session.selectedModel !== undefined ? { selectedModel: session.selectedModel } : {}),
    turns,
    history,
  };
}

/** Whether a link may leave the panel: only http and https addresses open. */
export function isOpenableLink(url: string): boolean {
  try {
    const protocol = new URL(url).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Shows what the session holds now, unless the pane left its conversation meanwhile. */
export function syncOpenInquiry(session: InquirySession): void {
  if (findOpenInquiry() === session) {
    useResultsPanelStore.setState({ inquiry: viewInquiry(session) });
  }
}
