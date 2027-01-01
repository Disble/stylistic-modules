import { expect } from '@playwright/test'
import type { Frame } from '@playwright/test'
import { test } from './fixture'
import { cards, documentText } from './suggestions'

function record(type: string, figures: object) {
  test.info().annotations.push({ type, description: JSON.stringify(figures) })
}

const trigger = (pane: Frame) => pane.getByTestId('results-filters-trigger')
const option = (pane: Frame, key: string) => pane.getByTestId('results-filter-option-' + key)
const items = (pane: Frame) => pane.locator('li[data-suggestion-id]')

async function select(pane: Frame, ...keys: string[]) {
  await trigger(pane).click()
  for (const key of keys) await option(pane, key).click()
  await trigger(pane).click()
}

async function counts(pane: Frame, expected: Record<string, number>) {
  const actual: Record<string, number> = {}
  for (const key of Object.keys(expected)) actual[key] = Number(await option(pane, key).locator('span').last().innerText())
  record('counts', actual)
  expect(actual).toEqual(expected)
}

test('filter by category and state, combine, clear and recover from zero results', async ({ pane }) => {
  await trigger(pane).click()
  await counts(pane, { 'categories-all': 60, 'categories-estilo': 11, 'states-all': 60, 'states-rejected': 12 })
  await option(pane, 'categories-estilo').click()
  await expect(items(pane)).toHaveCount(11)
  await option(pane, 'categories-puntuacion').click()
  await expect(items(pane)).toHaveCount(18)
  await option(pane, 'states-rejected').click()
  await expect(items(pane)).toHaveCount(2)
  await option(pane, 'states-failed').click()
  await counts(pane, {
    'categories-all': 24, 'categories-estilo': 4, 'categories-puntuacion': 1,
    'states-all': 18, 'states-accepted': 4, 'states-rejected': 2, 'states-failed': 3
  })
  const matching = cards.filter(card => ['estilo', 'puntuacion'].includes(card.category) && ['rejected', 'not-applied'].includes(card.status))
  expect(await items(pane).evaluateAll(rows => rows.map(row => row.dataset.suggestionId).sort())).toEqual(matching.map(card => card.id))
  await pane.getByTestId('results-filters-clear').click()
  await expect(items(pane)).toHaveCount(cards.length)
  await expect(pane.getByTestId('results-filters-clear')).toBeDisabled()
  await option(pane, 'states-rejected').click()
  await expect(items(pane)).toHaveCount(12)
  await counts(pane, { 'categories-puntuacion': 0 })
  await option(pane, 'categories-puntuacion').click()
  await trigger(pane).click()
  await expect(items(pane)).toHaveCount(0)
  await expect(pane.getByTestId('results-empty')).toBeVisible()
  await pane.getByTestId('results-filter-empty-clear').click()
  await expect(pane.getByTestId('results-filter-default')).toHaveText('Todas')
  await expect(items(pane)).toHaveCount(cards.length)
})

test('the Por revisar filter shows only the cards still to review', async ({ pane }) => {
  const toReview = cards.filter(card => card.status === 'pending')
  await trigger(pane).click()
  await counts(pane, { 'states-all': 60, 'states-pending': 24, 'states-accepted': 12, 'states-rejected': 12, 'states-failed': 12 })
  await option(pane, 'states-pending').click()
  await expect(items(pane)).toHaveCount(toReview.length)
  expect(await items(pane).evaluateAll(rows => rows.map(row => row.dataset.suggestionId).sort())).toEqual(toReview.map(card => card.id))
  await option(pane, 'categories-estilo').click()
  await expect(items(pane)).toHaveCount(5)
  await pane.getByTestId('results-filters-clear').click()
  await expect(items(pane)).toHaveCount(cards.length)
})

test('selected filters stay in one row with arrows, Tab and removal', async ({ pane, host }) => {
  const bar = pane.getByTestId('results-summary-chips')
  const chips = pane.getByTestId('results-filter-selected-row').locator('button[data-filter-group]')
  const rail = pane.getByTestId('results-filter-rail-viewport')
  const prev = pane.getByTestId('results-filter-rail-prev')
  const next = pane.getByTestId('results-filter-rail-next')
  for (const width of [280, 480]) {
    await host.width(width)
    const height = await bar.evaluate(el => el.getBoundingClientRect().height)
    for (const [count, keys] of [
      [1, ['categories-estilo']],
      [4, ['categories-ortografia', 'states-rejected', 'states-failed']],
      [9, ['categories-puntuacion', 'categories-lexico', 'categories-gramatica', 'categories-tipografia', 'states-accepted']]
    ] as const) {
      await select(pane, ...keys)
      await expect(chips).toHaveCount(count)
      await expect(trigger(pane)).toContainText(`(${count})`)
      const tops = await chips.evaluateAll(els => els.map(el => el.getBoundingClientRect().top))
      const measured = await bar.evaluate(el => el.getBoundingClientRect().height)
      record('row', { width, count, measured, tops })
      expect(measured).toBe(height)
      expect(new Set(tops).size).toBe(1)
      if (count === 1) await expect(next).toHaveCount(0)
    }
    await expect(prev).toBeDisabled()
    await next.click()
    await expect.poll(() => rail.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
    await prev.click()
    await expect(prev).toBeDisabled()
    await trigger(pane).focus()
    for (let i = 0; i < 9; i++) {
      await pane.page().keyboard.press('Tab')
      await expect(chips.nth(i)).toBeFocused()
      await expect.poll(() => rail.evaluate(el => {
        const bounds = el.getBoundingClientRect()
        const focus = document.activeElement!.getBoundingClientRect()
        return Math.max(bounds.left - focus.left, focus.right - bounds.right)
      })).toBeLessThanOrEqual(1)
    }
    await expect(next).toBeDisabled()
    await chips.last().press('Enter')
    await expect(chips).toHaveCount(8)
    await expect(chips.last()).toBeFocused()
    for (let i = 8; i > 0; i--) await chips.last().click()
    await expect(pane.getByTestId('results-filter-default')).toHaveText('Todas')
    await expect(trigger(pane)).toBeFocused()
    await expect(items(pane)).toHaveCount(cards.length)
  }
})

async function checkPane(pane: Frame, step: string) {
  const size = await pane.evaluate(() => ({
    width: innerWidth, height: innerHeight, document: document.documentElement.scrollHeight, top: scrollY
  }))
  record(step, size)
  expect(size, step).toMatchObject({ document: size.height, top: 0 })
  return size.height
}

test('wheel stays inside the list, at its end and over settings', async ({ pane, host }) => {
  const list = pane.getByTestId('results-panel')
  for (const width of [280, 480]) {
    await host.width(width)
    await list.evaluate(el => { el.scrollTop = 0 })
    await checkPane(pane, 'start')
    await list.hover()
    await pane.page().mouse.wheel(0, 100000)
    await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await expect.poll(() => list.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(1)
    await expect(items(pane).last()).toBeInViewport()
    record('list', await list.evaluate(el => ({ width: innerWidth, height: el.clientHeight, content: el.scrollHeight, end: el.scrollTop })))
    for (const target of ['results-panel', 'open-settings-button']) {
      await pane.getByTestId(target).hover()
      await pane.page().mouse.wheel(0, 500)
      await pane.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
      await checkPane(pane, target)
      await expect(items(pane).last()).toBeInViewport()
    }
  }
})

test('accept and reject under a filter update the document and counts', async ({ pane, host }) => {
  await select(pane, 'categories-estilo')
  const pending = pane.getByTestId('results-list-active').locator('li[data-suggestion-id]')
  await expect(pending).toHaveCount(5)
  const [first, second] = cards
  const changed = documentText.replace(first.anchor, first.proposed)
  for (const [card, action, remaining] of [[first, 'accept', 4], [second, 'reject', 3]] as const) {
    await pane.locator(`[data-suggestion-id="${card.id}"][data-action="${action}"]`).click()
    await expect(pending).toHaveCount(remaining)
    // The pane moves the card optimistically, before the host confirms the edit.
    const processed = pane.getByTestId('results-list-processed').locator(`li[data-suggestion-id="${card.id}"]`)
    await expect(processed).toHaveCount(1)
    await expect(processed).toHaveAttribute('data-card-state', action === 'accept' ? 'accepted' : 'rejected', { timeout: 45000 })
    expect(await host.text()).toBe(changed)
    await expect.poll(host.savedText).toBe(changed)
    await expect(items(pane)).toHaveCount(11)
    await trigger(pane).click()
    await counts(pane, { 'states-all': 11, 'states-accepted': 3, 'states-rejected': action === 'accept' ? 2 : 3 })
    await trigger(pane).click()
  }
})

test('an inquiry with Diferencias open does not grow the pane', async ({ pane }) => {
  const height = await checkPane(pane, 'before inquiry')
  await pane.locator('[data-action="inquire"]').first().click()
  for (let turn = 1; turn <= 3; turn++) {
    await pane.getByTestId('inquiry-question').fill(`¿Por qué propones este cambio? (${turn})`)
    await pane.getByTestId('inquiry-send').click()
    await expect(pane.getByTestId('inquiry-answer')).toHaveCount(turn)
  }
  await pane.getByTestId('inquiry-differences-toggle').last().click()
  await expect(pane.getByTestId('inquiry-differences')).toBeVisible()
  const log = pane.getByRole('log')
  await expect.poll(() => log.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0)
  expect(await checkPane(pane, 'differences')).toBe(height)
})

test('scrollbars follow live theme changes', async ({ pane, host }, info) => {
  const results = pane.getByTestId('results-panel')
  for (const theme of ['dark', 'light'] as const) {
    await host.theme(theme)
    await expect.poll(() => results.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
    await expect(results).toHaveCSS('color-scheme', theme)
    await expect(pane.locator('html')).toHaveCSS('color-scheme', theme)
    record('theme', { theme, scheme: await results.evaluate(el => getComputedStyle(el).colorScheme) })
    await results.screenshot({ path: info.outputPath(theme + '.png') })
    await info.attach(theme, { path: info.outputPath(theme + '.png') })
  }
})
