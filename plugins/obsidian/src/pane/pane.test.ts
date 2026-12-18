import { describe, expect, it } from 'vitest'
import { isDarkTheme } from './pane.helpers'

/** The body of an Obsidian window with the given classes. */
const bodyWith = (...classes: string[]): Pick<HTMLElement, 'classList'> => ({ classList: { contains: (name: string) => classes.includes(name) } as DOMTokenList })

describe('isDarkTheme', () => {
  it('is dark when Obsidian draws its dark theme, and light otherwise', () => {
    expect(isDarkTheme(bodyWith('theme-dark', 'mod-windows'))).toBe(true)
    expect(isDarkTheme(bodyWith('theme-light', 'mod-windows'))).toBe(false)
  })
})
