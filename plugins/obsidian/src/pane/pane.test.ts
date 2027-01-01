import { describe, expect, it } from 'vitest'
import { applyFrameTheme, isDarkTheme } from './pane.helpers'

/** The body of an Obsidian window with the given classes. */
const bodyWith = (...classes: string[]): Pick<HTMLElement, 'classList'> => ({ classList: { contains: (name: string) => classes.includes(name) } as DOMTokenList })

describe('isDarkTheme', () => {
  it('is dark when Obsidian draws its dark theme, and light otherwise', () => {
    expect(isDarkTheme(bodyWith('theme-dark', 'mod-windows'))).toBe(true)
    expect(isDarkTheme(bodyWith('theme-light', 'mod-windows'))).toBe(false)
  })
})

describe('applyFrameTheme', () => {
  it('switches the native scrollbar scheme with the background on the same frame', () => {
    const page = { documentElement: { style: { colorScheme: '' } }, body: { style: { backgroundColor: '' } } }
    applyFrameTheme(page, true, '#222')
    expect(page.documentElement.style.colorScheme).toBe('dark')
    expect(page.body.style.backgroundColor).toBe('#222')
    applyFrameTheme(page, false, '#fff')
    expect(page.documentElement.style.colorScheme).toBe('light')
    expect(page.body.style.backgroundColor).toBe('#fff')
  })
})
