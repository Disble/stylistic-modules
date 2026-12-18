import { webDarkTheme } from "@fluentui/react-components";
import type { PaneColors } from "./PaneTheme.types";

/** The pane's colours in the light theme: the values it always had. */
export const LIGHT_PANE_COLORS: PaneColors = {
  stylisticPillMutedForeground: "#707070",
  stylisticPillDotBackground: "#C7C7C7",
  stylisticInstructionsBackground: "#F5F8FC",
  stylisticQuillHalo: "#F3F8FE",
  stylisticQuillPaper: "#FFFFFF",
  stylisticQuillPaperStroke: "#96C6FA",
  stylisticQuillFold: "#B4D6FA",
  stylisticQuillLine: "#CFE4FA",
  stylisticQuillInk: "#0F6CBD",
  stylisticQuillFrom: "#0B47C2",
  stylisticQuillTo: "#4C9BF2",
  stylisticSwooshFrom: "#0F6CBD",
  stylisticSwooshTo: "#B4D6FA",
};

/** The pane's colours in the dark theme (approved mockup). */
export const DARK_PANE_COLORS: PaneColors = {
  stylisticPillMutedForeground: "#BDBDBD",
  stylisticPillDotBackground: "#5C5C5C",
  stylisticInstructionsBackground: "#1F2630",
  stylisticQuillHalo: "#1B2633",
  stylisticQuillPaper: "#2B2B2B",
  stylisticQuillPaperStroke: "#479EF5",
  stylisticQuillFold: "#2E5A88",
  stylisticQuillLine: "#3A6A9E",
  stylisticQuillInk: "#479EF5",
  stylisticQuillFrom: "#2886DE",
  stylisticQuillTo: "#77B7F7",
  stylisticSwooshFrom: "#479EF5",
  stylisticSwooshTo: "#2E5A88",
};

/**
 * Darker fills for the badges of the dark theme: Fluent's own fills keep their text near 5:1, and the author asked for
 * more contrast in the badges. Each one brings its text to at least 7:1.
 */
export const DARK_BADGE_FILLS = {
  colorPaletteCornflowerBackground2: "#253371",
  colorPaletteLavenderBackground2: "#362E6E",
  colorPaletteLightTealBackground2: "#00474C",
  colorPalettePeachBackground2: "#643700",
  colorPaletteMarigoldBackground2: "#5C4000",
  colorBrandBackground2: "#061B2C",
} as const;

/** The page behind the pane: Word's task pane page in light, the pane's own background in dark. */
export const PANE_BACKGROUND = {
  light: "#fafafa",
  dark: webDarkTheme.colorNeutralBackground1,
} as const;

/** The pane's colours as CSS values for its styles, as Fluent's `tokens` are for its own. */
export const paneTokens = Object.fromEntries(
  Object.keys(LIGHT_PANE_COLORS).map((name) => [name, `var(--${name})`])
) as Record<keyof PaneColors, string>;
