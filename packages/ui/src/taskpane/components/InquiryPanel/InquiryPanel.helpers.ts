import type { InquiryPanelSelection } from "./InquiryPanel.types";

/** The citation key chosen for a turn, when the selection belongs to it. */
export function selectedCitationKey(
  selection: InquiryPanelSelection | undefined,
  turnId: number
): string | undefined {
  return selection?.turnId === turnId ? selection.citationKey : undefined;
}

/** The source number chosen for a turn, when the selection belongs to it. */
export function selectedSourceNumber(
  selection: InquiryPanelSelection | undefined,
  turnId: number
): number | undefined {
  return selection?.turnId === turnId ? selection.number : undefined;
}
