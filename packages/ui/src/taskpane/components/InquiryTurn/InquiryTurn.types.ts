import type * as React from "react";
import type { InquirySentContext } from "@stylistic/core";
import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by one exchange of the conversation. */
export type InquiryTurnClasses = ClassSlots<"question" | "allowed">;

/** Props of one exchange in the visible conversation. */
export type InquiryTurnProps = Readonly<{
  turn: ResultsPanelInquiry["turns"][number];
  sent: InquirySentContext;
  isSourcesOpen: boolean;
  isActivityOpen: boolean;
  isDetailOpen: (index: number) => boolean;
  selectedCitationKey: string | undefined;
  selectedSource: number | undefined;
  selectionFocus: number | undefined;
  permission?: React.ReactNode;
  onOpenCitation: (number: number, citationKey: string) => void;
  onCitationRef: (number: number, citationKey: string, element: HTMLButtonElement | null) => void;
  onOpenOriginal: (url: string) => void;
  onReturnToPassage: (number: number) => void;
  onToggleActivity: () => void;
  onToggleDetail: (index: number) => void;
  onToggleSources: () => void;
}>;
