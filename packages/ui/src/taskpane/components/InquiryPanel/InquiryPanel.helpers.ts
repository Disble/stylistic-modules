import type { InquiryPanelSelection } from "./InquiryPanel.types";

/** The source number chosen for a turn, when the selection belongs to it. */
export function selectedSourceNumber(
  selection: InquiryPanelSelection | undefined,
  turnId: number
): number | undefined {
  return selection?.turnId === turnId ? selection.number : undefined;
}
