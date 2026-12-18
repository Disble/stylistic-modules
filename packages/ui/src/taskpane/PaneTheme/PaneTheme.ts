import { webDarkTheme, webLightTheme } from "@fluentui/react-components";
import {
  DARK_BADGE_FILLS,
  DARK_PANE_COLORS,
  LIGHT_PANE_COLORS,
  PANE_BACKGROUND,
} from "./PaneTheme.constants";
import type { PaneTheme } from "./PaneTheme.types";

/** The pane light or dark, as the host's own theme is: every host draws the same pane. */
export function paneTheme(dark: boolean): PaneTheme {
  if (!dark)
    return {
      fluent: { ...webLightTheme, ...LIGHT_PANE_COLORS },
      background: PANE_BACKGROUND.light,
    };
  return {
    fluent: { ...webDarkTheme, ...DARK_BADGE_FILLS, ...DARK_PANE_COLORS },
    background: PANE_BACKGROUND.dark,
  };
}
