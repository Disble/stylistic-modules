import { DARK_THEME_CLASS } from './pane.constants'

/** Whether Obsidian draws its dark theme, which it marks on the window's body. */
export function isDarkTheme(body: Pick<HTMLElement, 'classList'>): boolean {
  return body.classList.contains(DARK_THEME_CLASS)
}

/** Native controls in the frame do not inherit Obsidian's color scheme. */
export function applyFrameTheme(
  page: { documentElement: { style: { colorScheme: string } }; body: { style: { backgroundColor: string } } },
  dark: boolean,
  background: string
): void {
  page.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  page.body.style.backgroundColor = background
}
