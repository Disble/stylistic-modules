import * as React from "react";
import {
  allowResultsPanelInquiryWeb,
  closeResultsPanelInquiry,
  declineResultsPanelInquiryWeb,
  editResultsPanelInquiry,
  openResultsPanelSource,
  sendResultsPanelInquiry,
  useResultsPanelStore,
} from "../../ResultsPanelStore";
import { useInquiryPanelStyles } from "./InquiryPanel.styles";
import type { InquiryPanelDisclosures, InquiryPanelViewModel } from "./InquiryPanel.types";

/** Reads the open conversation and answers the panel's buttons and keys. */
export function useInquiryPanel(): InquiryPanelViewModel {
  const inquiry = useResultsPanelStore((state) => state.inquiry);
  const styles = useInquiryPanelStyles();
  const hasTurns = inquiry !== undefined && inquiry.turns.length > 0;
  const [isReferenceOpen, setIsReferenceOpen] = React.useState(!hasTurns);
  const [disclosures, setDisclosures] = React.useState<InquiryPanelDisclosures>({
    sources: {},
    activity: {},
  });
  const [focusTarget] = React.useState<{ element: HTMLElement | null }>(() => ({
    element: null,
  }));

  const onQuestionRef = React.useCallback(
    (element: HTMLElement | null) => {
      focusTarget.element = element;
      if (element) {
        element.focus();
      }
    },
    [focusTarget]
  );

  const send = (): void => {
    // The first question makes room for the conversation; later the author decides.
    if (inquiry?.canSend && !hasTurns) {
      setIsReferenceOpen(false);
    }
    void sendResultsPanelInquiry();
  };

  const keepFocus = (): void => {
    focusTarget.element?.focus();
  };

  return {
    classes: {
      root: styles.root,
      header: styles.header,
      title: styles.title,
      conversation: styles.conversation,
      waiting: styles.waiting,
      question: styles.question,
      permission: styles.permission,
      permissionQuestion: styles.permissionQuestion,
      permissionActions: styles.permissionActions,
      note: styles.note,
      hint: styles.hint,
      composer: styles.composer,
      error: styles.error,
      send: styles.send,
    },
    inquiry,
    isReferenceOpen,
    isSourcesOpen: (turnId) => disclosures.sources[turnId] === true,
    isActivityOpen: (turnId) => disclosures.activity[turnId] === true,
    selection: disclosures.selection,
    onAllowWeb: () => {
      void allowResultsPanelInquiryWeb();
      keepFocus();
    },
    onBack: closeResultsPanelInquiry,
    onDeclineWeb: () => {
      declineResultsPanelInquiryWeb();
      keepFocus();
    },
    onDraftChange: editResultsPanelInquiry,
    onOpenCitation: (turnId, number) => {
      setDisclosures((current) => ({
        ...current,
        sources: { ...current.sources, [turnId]: true },
        selection: {
          turnId,
          number,
          focus: (current.selection?.focus ?? 0) + 1,
        },
      }));
    },
    onOpenOriginal: openResultsPanelSource,
    onPanelKeyDown: (event) => {
      if (event.key === "Escape") {
        closeResultsPanelInquiry();
      }
    },
    onQuestionKeyDown: (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        send();
      }
    },
    onQuestionRef,
    onSend: send,
    onToggleActivity: (turnId) => {
      setDisclosures((current) => ({
        ...current,
        activity: {
          ...current.activity,
          [turnId]: current.activity[turnId] !== true,
        },
      }));
    },
    onToggleReference: () => setIsReferenceOpen((isOpen) => !isOpen),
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
