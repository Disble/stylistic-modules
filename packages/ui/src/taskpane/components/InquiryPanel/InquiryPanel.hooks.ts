import * as React from "react";
import {
  closeResultsPanelInquiry,
  editResultsPanelInquiry,
  sendResultsPanelInquiry,
  useResultsPanelStore,
} from "../../ResultsPanelStore";
import { useInquiryPanelStyles } from "./InquiryPanel.styles";
import type { InquiryPanelViewModel } from "./InquiryPanel.types";

/** Reads the open conversation and answers the panel's buttons and keys. */
export function useInquiryPanel(): InquiryPanelViewModel {
  const inquiry = useResultsPanelStore((state) => state.inquiry);
  const styles = useInquiryPanelStyles();
  const hasTurns = inquiry !== undefined && inquiry.turns.length > 0;
  const [isReferenceOpen, setIsReferenceOpen] = React.useState(!hasTurns);

  const send = (): void => {
    // The first question makes room for the conversation; later the author decides.
    if (inquiry?.canSend && !hasTurns) {
      setIsReferenceOpen(false);
    }
    void sendResultsPanelInquiry();
  };

  return {
    classes: {
      root: styles.root,
      header: styles.header,
      title: styles.title,
      conversation: styles.conversation,
      exchange: styles.exchange,
      question: styles.question,
      answer: styles.answer,
      hint: styles.hint,
      composer: styles.composer,
      error: styles.error,
      send: styles.send,
    },
    inquiry,
    isReferenceOpen,
    onBack: closeResultsPanelInquiry,
    onDraftChange: editResultsPanelInquiry,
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
    onSend: send,
    onToggleReference: () => setIsReferenceOpen((isOpen) => !isOpen),
  };
}
