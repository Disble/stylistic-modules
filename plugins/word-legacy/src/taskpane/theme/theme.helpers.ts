import { DARK_BELOW } from './theme.constants'

/** The relative luminance (WCAG) of a `#RRGGBB` colour, or undefined when the text is not that. */
function luminanceOf(color: string): number | undefined {
  const parts = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(color)
  if (!parts) return undefined
  const channels: number[] = []
  for (let i = 1; i <= 3; i++) {
    const value = parseInt(parts[i] as string, 16) / 255
    channels.push(value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4))
  }
  return 0.2126 * (channels[0] as number) + 0.7152 * (channels[1] as number) + 0.0722 * (channels[2] as number)
}

/** True when Office reports a body background colour that is dark. A missing or unreadable colour is not dark. */
export function isDarkColor(color: string | undefined): boolean {
  if (color === undefined) return false
  const luminance = luminanceOf(color)
  return luminance !== undefined && luminance < DARK_BELOW
}

/** The WCAG contrast ratio of two `#RRGGBB` colours. */
export function contrastOf(first: string, second: string): number {
  const a = luminanceOf(first) as number
  const b = luminanceOf(second) as number
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
