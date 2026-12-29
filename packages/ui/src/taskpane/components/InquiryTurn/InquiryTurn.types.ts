import type { ResultsPanelInquiry } from "../../ResultsPanelStore";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by one exchange of the conversation. */
export type InquiryTurnClasses = ClassSlots<"exchange" | "question" | "allowed">;

/** Props of one exchange in the visible conversation. */
export type InquiryTurnProps = Readonly<{
  turn: ResultsPanelInquiry["turns"][number];
  isSourcesOpen: boolean;
  isActivityOpen: boolean;
  selectedSource: number | undefined;
  selectionFocus: number | undefined;
  onOpenCitation: (number: number) => void;
  onOpenOriginal: (url: string) => void;
  onToggleActivity: () => void;
  onToggleSources: () => void;
}>;
