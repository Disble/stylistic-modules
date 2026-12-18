import { DARK_STYLESHEET, STYLESHEET_ID } from './theme.constants'
import { isDarkColor } from './theme.helpers'
import type { OfficeThemeColors } from './theme.types'

/** Swaps the page's stylesheet for the dark one when Office's body background is dark. Read once, when the pane starts. */
export function applyOfficeTheme(doc: Document, theme: OfficeThemeColors | undefined): void {
  if (!theme || !isDarkColor(theme.bodyBackgroundColor)) return
  const link = doc.getElementById(STYLESHEET_ID)
  if (link) link.setAttribute('href', DARK_STYLESHEET)
}
