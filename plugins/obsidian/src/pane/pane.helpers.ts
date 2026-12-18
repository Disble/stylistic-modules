import { DARK_THEME_CLASS } from './pane.constants'

/** Whether Obsidian draws its dark theme, which it marks on the window's body. */
export function isDarkTheme(body: Pick<HTMLElement, 'classList'>): boolean {
  return body.classList.contains(DARK_THEME_CLASS)
}
