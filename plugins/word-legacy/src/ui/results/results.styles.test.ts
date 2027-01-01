import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

/** The new filter styles keep the pane font, theme tokens and IE11 rules. */
describe('the category and state filter stylesheet', () => {
  const chip = readFileSync('src/ui/kit/chip/chip.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const start = css.indexOf('.filters {')
  const end = css.indexOf('.section-head', start)
  const filters = start >= 0 && end > start ? css.slice(start, end) : ''

  it('uses the pane font on chips and only theme tokens for colours (S12)', function () {
    expect(chip).toMatch(/\.chip \{[^}]*font-family: inherit/)
    expect(chip).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
    expect(filters.length).toBeGreaterThan(0)
    expect(filters).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
  })

  it('scrolls the rail inside its viewport, hides its scrollbar in Trident and hides arrows when it fits (S6)', function () {
    expect(filters).toMatch(/\.rail-viewport \{[^}]*-ms-overflow-style: none/)
    expect(filters).toMatch(/\.filter-selected-row \.rail-btn \{[^}]*display: none/)
    expect(filters).toMatch(/\.filter-selected-row\.has-scroll \.rail-btn \{[^}]*display: inline-flex/)
    expect(filters).not.toMatch(/display:\s*grid|position:\s*sticky|(^|[^-])\bgap:/)
  })

  it('lets the rail wrap shrink to the row in Trident (S6)', function () {
    expect(filters).toMatch(/\.rail-wrap \{[^}]*-ms-flex: 1 1 0px/)
    expect(filters).toMatch(/\.rail-wrap \{[^}]*flex: 1 1 0px/)
  })

  it('keeps filter chips at their content width in Trident flex rows (S6)', function () {
    expect(chip).toMatch(/\.chip \{[^}]*-ms-flex: 0 0 auto/)
    expect(chip).toMatch(/\.chip \{[^}]*flex: 0 0 auto/)
  })

  it('keeps the artboard spacing: 8 px under the button when closed, 12 px around groups when open (S8)', function () {
    expect(filters).toMatch(/\.filters \{[^}]*padding: var\(--space-8\) 0/)
    expect(filters).toMatch(/\.filter-selected-row \{[^}]*margin-top: var\(--space-8\)/)
    expect(filters).toMatch(/\.filter-panel \{[^}]*margin-top: var\(--space-12\)/)
    expect(filters).toMatch(/\.filter-group \+ \.filter-group \{[^}]*margin-top: var\(--space-12\)/)
  })
})
