import * as React from "react";
import {
  allowResultsPanelInquiryWeb,
  closeResultsPanelInquiry,
  declineResultsPanelInquiryWeb,
  editResultsPanelInquiry,
  openResultsPanelSource,
  retryResultsPanelInquiry,
  sendResultsPanelInquiry,
  setResultsPanelInquiryModel,
  stopResultsPanelInquiry,
  useResultsPanelStore,
  useResultsPanelAlternative,
} from "../../ResultsPanelStore";
import { INQUIRY_LIVE_CLOCK_MS } from "./InquiryPanel.constants";
import { inquiryPanelAnnouncement, settleWaitFocus } from "./InquiryPanel.helpers";
import { useInquiryPanelStyles } from "./InquiryPanel.styles";
import type {
  InquiryFocusState,
  InquiryPanelDisclosures,
  InquiryPanelViewModel,
} from "./InquiryPanel.types";

/** Reads the open conversation and answers the panel's buttons and keys. */
export function useInquiryPanel(): InquiryPanelViewModel {
  const inquiry = useResultsPanelStore((state) => state.inquiry);
  const canInquire = useResultsPanelStore((state) => state.canInquire);
  const canUpdate = useResultsPanelStore((state) => state.canUpdate === true);
  const styles = useInquiryPanelStyles();
  const hasHistory =
    inquiry !== undefined && (inquiry.history.length > 0 || inquiry.turns.length > 0);
  const isPending = inquiry?.pending === true;
  const lastHistory =
    inquiry !== undefined && inquiry.history.length > 0
      ? inquiry.history[inquiry.history.length - 1]
      : undefined;
  const [referenceOpen, setReferenceOpen] = React.useState(!hasHistory && !isPending);
  const [disclosures, setDisclosures] = React.useState<InquiryPanelDisclosures>({
    sources: {},
    activity: {},
    details: {},
    alternatives: {},
  });
  const [focusTarget] = React.useState<{ element: HTMLTextAreaElement | null }>(() => ({
    element: null,
  }));
  const [focusState] = React.useState<InquiryFocusState>(() => ({
    atEnd: true,
    bodyElement: null,
    modelSelect: null,
    pendingFocused: false,
    pendingWasWaiting: false,
    retryElement: null,
    summaryElement: null,
    restoreRetry: false,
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

  const pendingPartial = isPending && inquiry !== undefined ? inquiry.pendingPartial : "";

  React.useEffect(() => {
    if (!isPending || !pendingPartial) return;
    const body = focusState.bodyElement;
    if (!body || !focusState.atEnd) return;
    body.scrollTop = body.scrollHeight;
  }, [isPending, pendingPartial, focusState]);

  React.useEffect(() => {
    settleWaitFocus(focusState, inquiry, isPending, lastHistory, focusTarget);
  }, [isPending, inquiry, lastHistory, focusState, focusTarget]);

  const nextAnnouncement = inquiryPanelAnnouncement(inquiry, isPending, pendingStartedAt);
  const announceKey = nextAnnouncement.key;
  const announceText = nextAnnouncement.text;
  const announceTurnId = nextAnnouncement.turnId;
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

  const onRetryRef = React.useCallback(
    (element: HTMLButtonElement | null) => {
      focusState.retryElement = element;
      if (element && focusState.restoreRetry) {
        focusState.restoreRetry = false;
        element.focus();
      }
    },
    [focusState]
  );

  const onBodyRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      focusState.bodyElement = element;
      if (element) focusState.atEnd = true;
    },
    [focusState]
  );

  const onModelSelectRef = React.useCallback(
    (element: HTMLSelectElement | null) => {
      focusState.modelSelect = element;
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
      partial: styles.partial,
      permission: styles.permission,
      permissionQuestion: styles.permissionQuestion,
      permissionActions: styles.permissionActions,
      permissionAction: styles.permissionAction,
      webNote: styles.webNote,
    },
    inquiry,
    isReferenceOpen: !isPending && referenceOpen,
    isSourcesOpen: (turnId) => disclosures.sources[turnId] === true,
    isActivityOpen: (owner) => disclosures.activity[owner] === true,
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
    onBodyRef,
    onBodyScroll: () => {
      const body = focusState.bodyElement;
      if (!body) return;
      focusState.atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    },
    onChangeModel: () => {
      const select = focusState.modelSelect;
      if (!select) return;
      select.focus();
      const picker = (select as HTMLSelectElement & { showPicker?: () => void }).showPicker;
      if (typeof picker === "function") {
        try {
          picker.call(select);
        } catch {
          // The host may not allow opening the picker here; the selector still has the focus.
        }
      }
    },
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
    onModelSelectRef,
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
    onRetry: () => {
      keepFocus();
      void retryResultsPanelInquiry();
    },
    onRetryRef,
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
    onStop: () => {
      stopResultsPanelInquiry();
      keepFocus();
    },
    onSummaryRef,
    onToggleActivity: (owner) => {
      setDisclosures((current) => ({
        ...current,
        activity: {
          ...current.activity,
          [owner]: current.activity[owner] !== true,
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
