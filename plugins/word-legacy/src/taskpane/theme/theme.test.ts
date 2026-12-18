import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyOfficeTheme } from './theme'
import { contrastOf } from './theme.helpers'

/** The page's stylesheet link, as taskpane.html has it. */
function link(): HTMLLinkElement {
  return document.getElementById('theme-css') as HTMLLinkElement
}

/** Every `--name: value` of a token file. */
function tokensOf(css: string): { [name: string]: string } {
  const found: { [name: string]: string } = {}
  const pattern = /(--[\w-]+):\s*([^;]+);/g
  let match = pattern.exec(css)
  while (match) {
    found[match[1] as string] = (match[2] as string).trim()
    match = pattern.exec(css)
  }
  return found
}

describe('applyOfficeTheme', () => {
  beforeEach(() => {
    document.head.innerHTML = '<link id="theme-css" rel="stylesheet" href="taskpane.css">'
  })

  it('loads the dark stylesheet when the Office body background is dark', () => {
    applyOfficeTheme(document, { bodyBackgroundColor: '#262626' })
    expect(link().getAttribute('href')).toBe('taskpane-dark.css')
  })

  it('treats black as dark', () => {
    applyOfficeTheme(document, { bodyBackgroundColor: '#000000' })
    expect(link().getAttribute('href')).toBe('taskpane-dark.css')
  })

  it('keeps the light stylesheet when the body background is light', () => {
    applyOfficeTheme(document, { bodyBackgroundColor: '#FFFFFF' })
    expect(link().getAttribute('href')).toBe('taskpane.css')
  })

  it('keeps the light stylesheet when Office has no theme or no colour', () => {
    applyOfficeTheme(document, undefined)
    expect(link().getAttribute('href')).toBe('taskpane.css')
    applyOfficeTheme(document, {})
    expect(link().getAttribute('href')).toBe('taskpane.css')
    applyOfficeTheme(document, { bodyBackgroundColor: 'transparent' })
    expect(link().getAttribute('href')).toBe('taskpane.css')
  })
})

describe('the dark tokens', () => {
  // vitest empties css files, even with ?raw: read them from the plugin folder it runs in.
  const light = tokensOf(readFileSync('src/ui/kit/tokens/tokens.css', 'utf8'))
  const dark = tokensOf(readFileSync('src/ui/kit/tokens/tokens-dark.css', 'utf8'))

  it('give a dark value to every colour token of the light file', () => {
    const colours = Object.keys(light).filter((name) => name.indexOf('--color-') === 0)
    expect(colours.length).toBeGreaterThan(40)
    for (const name of colours) expect(dark[name], name).toBeDefined()
  })

  it('bring every pill text to at least 7:1 on its fill', () => {
    const pairs: string[][] = [
      ['--color-pill-text', '--color-pill'],
      ['--color-pill-grammar-text', '--color-pill-grammar'],
      ['--color-pill-spelling-text', '--color-pill-spelling'],
      ['--color-pill-punctuation-text', '--color-pill-punctuation'],
      ['--color-pill-style-text', '--color-pill-style'],
      ['--color-brand-foreground', '--color-brand-tint'],
      ['--color-warning-text', '--color-warning-surface'],
      ['--color-text-faint', '--color-surface']
    ]
    for (const pair of pairs) {
      const ratio = contrastOf(dark[pair[0] as string] as string, dark[pair[1] as string] as string)
      expect(ratio, pair.join(' on ')).toBeGreaterThanOrEqual(7)
    }
  })
})
