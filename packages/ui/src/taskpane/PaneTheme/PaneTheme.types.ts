import type { Theme } from "@fluentui/react-components";

/** The pane's own colours, beyond Fluent's tokens: each one a CSS variable the theme defines. */
export interface PaneColors {
  stylisticPillMutedForeground: string;
  stylisticPillDotBackground: string;
  stylisticInstructionsBackground: string;
  stylisticQuillHalo: string;
  stylisticQuillPaper: string;
  stylisticQuillPaperStroke: string;
  stylisticQuillFold: string;
  stylisticQuillLine: string;
  stylisticQuillInk: string;
  stylisticQuillFrom: string;
  stylisticQuillTo: string;
  stylisticSwooshFrom: string;
  stylisticSwooshTo: string;
}

/** What a host needs to draw the pane light or dark. */
export interface PaneTheme {
  /** The theme for Fluent's provider: Fluent's own tokens plus the pane's colours. */
  fluent: Theme & PaneColors;
  /** The colour of the page behind the pane. */
  background: string;
}
