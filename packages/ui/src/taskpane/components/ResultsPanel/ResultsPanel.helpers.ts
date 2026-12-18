import { GROUP_TITLES } from "@stylistic/design";
import type { ResultsPanelCardState } from "../../ResultsPanelStore";
import { RESULTS_PANEL_SECTION_ORDER } from "./ResultsPanel.constants";
import type { ResultsPanelSection } from "./ResultsPanel.types";

/** Groups the visible cards under their section titles; a group without cards has no section. */
export function buildResultsPanelSections(
  cards: readonly ResultsPanelCardState[]
): ResultsPanelSection[] {
  return RESULTS_PANEL_SECTION_ORDER.flatMap((id) => {
    const inSection = cards.filter((card) => card.cardGroup === id);
    return inSection.length === 0
      ? []
      : [
          {
            id,
            title: GROUP_TITLES[id],
            count: inSection.length,
            cards: inSection,
          },
        ];
  });
}
