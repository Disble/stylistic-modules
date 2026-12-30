import * as React from "react";
import { inquiryStepLabel, inquiryStepsSummary } from "@stylistic/core";
import {
  allowResultsPanelInquiryWeb,
  closeResultsPanelInquiry,
  declineResultsPanelInquiryWeb,
  editResultsPanelInquiry,
  openResultsPanelSource,
  sendResultsPanelInquiry,
  setResultsPanelInquiryModel,
  useResultsPanelStore,
  useResultsPanelAlternative,
} from "../../ResultsPanelStore";
import { INQUIRY_LIVE_CLOCK_MS, INQUIRY_PANEL_COPY } from "./InquiryPanel.constants";
import { useInquiryPanelStyles } from "./InquiryPanel.styles";
import type { InquiryPanelDisclosures, InquiryPanelViewModel } from "./InquiryPanel.types";

/** Reads the open conversation and answers the panel's buttons and keys. */
export function useInquiryPanel(): InquiryPanelViewModel {
  const inquiry = useResultsPanelStore((state) => state.inquiry);
  const canInquire = useResultsPanelStore((state) => state.canInquire);
  const canUpdate = useResultsPanelStore((state) => state.canUpdate === true);
  const styles = useInquiryPanelStyles();
  const hasTurns = inquiry !== undefined && inquiry.turns.length > 0;
  const isPending = inquiry?.pending === true;
  const [referenceOpen, setReferenceOpen] = React.useState(!hasTurns && !isPending);
  const [disclosures, setDisclosures] = React.useState<InquiryPanelDisclosures>({
    sources: {},
    activity: {},
    details: {},
    alternatives: {},
  });
  const [focusTarget] = React.useState<{ element: HTMLTextAreaElement | null }>(() => ({
    element: null,
  }));
  const [focusState] = React.useState<{
    pendingFocused: boolean;
    pendingWasWaiting: boolean;
    summaryElement: HTMLButtonElement | null;
    restoreSummary: boolean;
  }>(() => ({
    pendingFocused: false,
    pendingWasWaiting: false,
    summaryElement: null,
    restoreSummary: false,
  }));
  const [citationElements] = React.useState<{
    byCitation: Record<string, HTMLButtonElement | null>;
    bySource: Record<string, { citationKey: string; element: HTMLButtonElement }>;
  }>(() => ({ byCitation: {}, bySource: {} }));
  const [now, setNow] = React.useState(() => Date.now());
  const [pendingStartedAt, setPendingStartedAt] = React.useState(0);
  const [paneVisible, setPaneVisible] = React.useState(
    () => !(typeof document !== "undefined" && document.visibilityState === "hidden")
  );

  React.useEffect(() => {
    if (!isPending) {
      return undefined;
    }
    const started = Date.now();
    setPendingStartedAt(started);
    setNow(started);
    return undefined;
  }, [isPending]);

  React.useEffect(() => {
    const host = typeof window !== "undefined" ? window : undefined;
    const doc = typeof document !== "undefined" ? document : undefined;
    const hide = (): void => setPaneVisible(false);
    const show = (): void => setPaneVisible(!(doc && doc.visibilityState === "hidden"));
    host?.addEventListener?.("pagehide", hide);
    host?.addEventListener?.("pageshow", show);
    doc?.addEventListener?.("visibilitychange", show);
    return () => {
      host?.removeEventListener?.("pagehide", hide);
      host?.removeEventListener?.("pageshow", show);
      doc?.removeEventListener?.("visibilitychange", show);
    };
  }, []);

  React.useEffect(() => {
    if (!isPending || !canInquire || !paneVisible) {
      return undefined;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), INQUIRY_LIVE_CLOCK_MS);
    return () => clearInterval(timer);
  }, [isPending, canInquire, paneVisible]);

  const lastTurn =
    inquiry !== undefined && inquiry.turns.length > 0
      ? inquiry.turns[inquiry.turns.length - 1]
      : undefined;

  React.useEffect(() => {
    if (isPending && inquiry !== undefined) {
      focusState.pendingWasWaiting = true;
      focusState.restoreSummary = false;
      return;
    }
    const wasWaiting = focusState.pendingWasWaiting;
    focusState.pendingWasWaiting = false;
    if (!wasWaiting || !focusState.pendingFocused || inquiry === undefined) {
      focusState.pendingFocused = false;
      focusState.restoreSummary = false;
      return;
    }
    focusState.pendingFocused = false;
    const doc = typeof document !== "undefined" ? document : undefined;
    const active = doc?.activeElement;
    if (
      doc &&
      active &&
      active !== doc.body &&
      active !== doc.documentElement &&
      active.isConnected !== false
    ) {
      focusState.restoreSummary = false;
      return;
    }
    if (!inquiry.error && lastTurn !== undefined && lastTurn.steps.length > 0) {
      if (focusState.summaryElement) {
        focusState.summaryElement.focus();
      } else {
        focusState.restoreSummary = true;
      }
      return;
    }
    focusTarget.element?.focus();
  }, [isPending, inquiry, lastTurn, focusState, focusTarget]);
  let announceKey = "";
  let announceText = "";
  let announceTurnId: number | undefined;
  if (inquiry !== undefined) {
    if (isPending) {
      const steps = inquiry.pendingSteps;
      let runningIndex = -1;
      for (let index = steps.length - 1; index >= 0; index -= 1) {
        const candidate = steps[index];
        if (candidate !== undefined && candidate.state === "running") {
          runningIndex = index;
          break;
        }
      }
      if (runningIndex >= 0) {
        const running = steps[runningIndex];
        if (running !== undefined) {
          announceKey = `pending:${pendingStartedAt}:${runningIndex}:${running.kind}:${running.query ?? ""}`;
          announceText = inquiryStepLabel(running);
        }
      } else if (steps.length === 0) {
        announceKey = `pending:${pendingStartedAt}:waiting`;
        announceText = inquiryStepLabel({ kind: "write_answer", state: "running", durationMs: 0 });
      }
    } else if (inquiry.error) {
      announceKey = `error:${inquiry.error}`;
      announceText = inquiry.error;
    } else if (lastTurn !== undefined) {
      const summary =
        lastTurn.steps.length > 0
          ? inquiryStepsSummary(lastTurn.steps, lastTurn.sources, lastTurn.elapsedMs)
          : INQUIRY_PANEL_COPY.answerReady;
      announceKey = `turn:${lastTurn.id}:${inquiry.canAllowWeb ? "permission" : "done"}`;
      announceText = inquiry.canAllowWeb
        ? `${summary}. ${INQUIRY_PANEL_COPY.webQuestion}`
        : summary;
      announceTurnId = lastTurn.id;
    }
  }
  const [announcer] = React.useState<{ key: string; text: string; seenTurn: number }>(() => ({
    key: announceKey,
    text: announceText,
    seenTurn: announceTurnId ?? -1,
  }));
  const [announcement, setAnnouncement] = React.useState(() => announceText);
  React.useEffect(() => {
    if (!announceKey || announceKey === announcer.key) {
      return;
    }
    announcer.key = announceKey;
    if (announceTurnId !== undefined && announceTurnId <= announcer.seenTurn) {
      return;
    }
    if (announceTurnId !== undefined) {
      announcer.seenTurn = announceTurnId;
    }
    if (announceText === announcer.text) {
      return;
    }
    announcer.text = announceText;
    setAnnouncement(announceText);
  }, [announceKey, announceText, announceTurnId]);

  const onQuestionRef = React.useCallback(
    (element: HTMLTextAreaElement | null) => {
      focusTarget.element = element;
      if (element) {
        element.focus();
      }
    },
    [focusTarget]
  );

  const onPendingFocus = React.useCallback(() => {
    focusState.pendingFocused = true;
  }, [focusState]);

  const onSummaryRef = React.useCallback(
    (element: HTMLButtonElement | null) => {
      focusState.summaryElement = element;
      if (element && focusState.restoreSummary) {
        focusState.restoreSummary = false;
        element.focus();
      }
    },
    [focusState]
  );

  const keepFocus = (): void => {
    focusTarget.element?.focus();
  };

  const send = (focusQuestion: boolean): void => {
    const canSend = inquiry?.canSend === true;
    if (canSend) {
      setReferenceOpen(false);
    }
    if (focusQuestion && canSend) {
      keepFocus();
    }
    void sendResultsPanelInquiry();
  };

  return {
    announcement,
    classes: {
      root: styles.root,
      header: styles.header,
      back: styles.back,
      icon: styles.icon,
      title: styles.title,
      body: styles.body,
      log: styles.log,
      sr: styles.sr,
      mine: styles.mine,
      permission: styles.permission,
      permissionQuestion: styles.permissionQuestion,
      permissionActions: styles.permissionActions,
      permissionAction: styles.permissionAction,
      webNote: styles.webNote,
    },
    inquiry,
    isReferenceOpen: !isPending && referenceOpen,
    isSourcesOpen: (turnId) => disclosures.sources[turnId] === true,
    isActivityOpen: (turnId) => disclosures.activity[turnId] === true,
    isAlternativeOpen: (turnId, optionIndex) =>
      disclosures.alternatives[`${turnId}:${optionIndex}`]?.open === true,
    alternativeBase: (turnId, optionIndex) =>
      disclosures.alternatives[`${turnId}:${optionIndex}`]?.base,
    canUseAlternative: canUpdate && inquiry?.card.type === "track-change",
    onUseAlternative: (text) => {
      if (inquiry) {
        useResultsPanelAlternative(inquiry.card.id, text);
      }
    },
    onToggleAlternative: (turnId, optionIndex) => {
      setDisclosures((current) => {
        const key = `${turnId}:${optionIndex}`;
        const previous = current.alternatives[key];
        return {
          ...current,
          alternatives: {
            ...current.alternatives,
            [key]: { ...previous, open: previous?.open !== true },
          },
        };
      });
    },
    onSelectAlternativeBase: (turnId, optionIndex, base) => {
      setDisclosures((current) => {
        const key = `${turnId}:${optionIndex}`;
        const previous = current.alternatives[key];
        return {
          ...current,
          alternatives: {
            ...current.alternatives,
            [key]: { open: previous?.open === true, base },
          },
        };
      });
    },
    isDetailOpen: (owner, index) => disclosures.details[`${owner}:${index}`] === true,
    selection: disclosures.selection,
    now,
    pendingStartedAt,
    onAllowWeb: () => {
      if (inquiry?.canAllowWeb) {
        setReferenceOpen(false);
      }
      void allowResultsPanelInquiryWeb();
      keepFocus();
    },
    onBack: closeResultsPanelInquiry,
    onCitationRef: (turnId, number, citationKey, element) => {
      const citationId = `${turnId}:${citationKey}`;
      const sourceId = `${turnId}:${number}`;
      if (element) {
        citationElements.byCitation[citationId] = element;
        citationElements.bySource[sourceId] = { citationKey, element };
      } else {
        delete citationElements.byCitation[citationId];
        if (citationElements.bySource[sourceId]?.citationKey === citationKey) {
          delete citationElements.bySource[sourceId];
        }
      }
    },
    onDeclineWeb: () => {
      declineResultsPanelInquiryWeb();
      keepFocus();
    },
    onDraftChange: editResultsPanelInquiry,
    onModelChange: setResultsPanelInquiryModel,
    onOpenCitation: (turnId, number, citationKey) => {
      setDisclosures((current) => ({
        ...current,
        sources: { ...current.sources, [turnId]: true },
        selection: {
          turnId,
          number,
          citationKey,
          focus: (current.selection?.focus ?? 0) + 1,
        },
      }));
    },
    onOpenOriginal: openResultsPanelSource,
    onPendingFocus,
    onPanelKeyDown: (event) => {
      if (event.key === "Escape") {
        closeResultsPanelInquiry();
      }
    },
    onQuestionKeyDown: (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        send(false);
      }
    },
    onQuestionRef,
    onReturnToPassage: (turnId, number) => {
      const sourceId = `${turnId}:${number}`;
      const current = disclosures.selection;
      const citationKey =
        current?.turnId === turnId && current.number === number
          ? current.citationKey
          : citationElements.bySource[sourceId]?.citationKey;
      if (!citationKey) {
        return;
      }
      citationElements.byCitation[`${turnId}:${citationKey}`]?.focus();
    },
    onSend: () => send(true),
    onSummaryRef,
    onToggleActivity: (turnId) => {
      setDisclosures((current) => ({
        ...current,
        activity: {
          ...current.activity,
          [turnId]: current.activity[turnId] !== true,
        },
      }));
    },
    onToggleDetail: (owner, index) => {
      const key = `${owner}:${index}`;
      setDisclosures((current) => ({
        ...current,
        details: { ...current.details, [key]: current.details[key] !== true },
      }));
    },
    onToggleReference: () => {
      if (isPending) {
        return;
      }
      setReferenceOpen((isOpen) => !isOpen);
    },
    onToggleSources: (turnId) => {
      setDisclosures((current) => {
        const isOpen = current.sources[turnId] === true;
        return {
          ...current,
          sources: { ...current.sources, [turnId]: !isOpen },
          ...(isOpen && current.selection?.turnId === turnId ? { selection: undefined } : {}),
        };
      });
    },
  };
}
