# Writing tests

Tests live in [pane.e2e.ts](../../tools/e2e/pane.e2e.ts) and run unchanged in Obsidian and Word. A test gets two fixtures and talks to the pane and the host, never to the program's own API.

## The two fixtures

- `pane`: the pane `Frame` after `host.reset()`. It captures console output and page errors and starts a trace for the test. A pass keeps `success.png`; a failure keeps `console.txt`, `failure.png` and `trace.zip`.
- `host`: the program and its stand-in Hub, one per worker. It exposes `page`, `reset()`, `width(px)`, `theme(value)`, `text()` and `savedText()`.

The full member list, with what each host does differently, is in [Reference](reference.md#pane-and-host).

## A complete example

Add tests next to the existing ones. This test is copied from `pane.e2e.ts`:

```ts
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
```

`trigger`, `option`, `items` and `counts` are helpers at the top of `pane.e2e.ts`. `cards` comes from `suggestions.ts`.

The test opens the filter panel, checks the chip counts, selects the «Por revisar» state, checks that the listed ids match the fixture, adds the Estilo category and clears the filter.

## Each test starts clean

Before every test the `pane` fixture calls `host.reset()`. When it returns:

- the review holds the 60 cards from `suggestions.ts`;
- no filter is selected;
- the note or document text is `documentText`;
- the pane width is 320 px.

The program window stays open between tests. Reset reuses it instead of launching again.

## Find elements

Select by `data-testid`, by `data-action`, or by ARIA role. Never select by visible text: the pane's copy can change, and a wording change should not break a test.

```ts
await pane.getByTestId('results-filters-trigger').click()
await pane.locator('[data-action="accept"]').first().click()
await expect(pane.getByTestId('results-list-active').locator('li[data-suggestion-id]')).toHaveCount(23)
```

Use the fixture data for ids and counts. The selector list is in [Reference](reference.md#selectors).

## Check the document changed

`host.text()` returns the text in the open note or document. `host.savedText()` returns the text saved on disk: for Obsidian it reads the synthetic note, and for Word it saves the document and reads it back. Expect a card's `anchor` to become its `proposed` text. This test can be pasted into `pane.e2e.ts`:

```ts
test('accepting a card changes the document', async ({ pane, host }) => {
  const [card] = cards
  await pane.locator(`[data-suggestion-id="${card.id}"][data-action="accept"]`).click()

  const row = pane.getByTestId('results-list-processed').locator(`li[data-suggestion-id="${card.id}"]`)
  await expect(row).toHaveAttribute('data-card-state', 'accepted', { timeout: 45000 })

  const changed = documentText.replace(card.anchor, card.proposed)
  expect(await host.text()).toBe(changed)
  await expect.poll(host.savedText).toBe(changed)
})
```

A moved card proves nothing: the pane moves a card to the processed list as soon as it is clicked, before the host confirms the edit. The test waits for `data-card-state` before it checks the text. `expect.poll` waits for the saved text, because the save reaches disk after the action finishes. Windows line endings are normalized, so comparisons stay exact.

In Word, both `text()` and `savedText()` return the original view of the document: insertions are removed, deletions are kept, and paragraphs are joined with a newline. That is what `documentText` describes. Only accepting a card changes the text; rejecting a card leaves it as it was.

## Width and theme

`await host.width(px)` sets the pane width before layout checks. In Obsidian it resizes the right split. In Word it emulates the page width over CDP, not the Word splitter, and records an `emulated width` annotation in `results.json`.

`await host.theme('light' | 'dark')` switches the theme in Obsidian. In Word it skips the whole test, because Word reads `Office.context.officeTheme` only at startup. Keep theme checks in their own test, so only that test skips in Word. `scrollbars follow live theme changes` is that test.

## Synthetic data

`suggestions.ts` builds `cards`: 60 cards over seven category keys and four states. `documentText` joins the 24 pending contexts with newlines. A card's `anchor` is `palabra<number>` and its `proposed` text is `corrección<number>`.

The fixture state `not-applied` is the filter state `failed` (shown as «No aplicadas»). `coherencia` is an unknown category: its cards count in the totals and in the state filters, but there is no category option for it.

Changing `suggestions.ts` changes counts asserted by other tests, such as 60, 24, 12, 11 or 5. Update them together. Word also seeds a real tracked-change wrapper for each pending card, so a different number of pending cards changes what reset seeds. The full table is in [Reference](reference.md#synthetic-data).

## Screenshots and figures

Playwright passes the test's `info` as the third argument after the fixtures. Use `info.outputPath` to save an extra screenshot in the test's output directory:

```ts
test('the open filters fit at 280 px', async ({ pane, host }, info) => {
  await host.width(280)
  await trigger(pane).click()
  await host.page.screenshot({ path: info.outputPath('open-filters.png') })
})
```

Files written with `info.outputPath` stay in that test's output directory under `dist/e2e/<run>/tests/`.

For measurements, call the `record` helper from `pane.e2e.ts`:

```ts
record('row', { width: 280, height: 69 })
```

It pushes a JSON annotation that appears in `results.json`, next to the automatic `emulated width` annotations from Word.

## Checklist

- [ ] The test failed first, for the right reason.
- [ ] Waits use `expect` or `expect.poll`; there are no fixed pauses.
- [ ] The test contains no Obsidian or Word API names.
- [ ] The test passes in both programs, or skips with a clear reason.
- [ ] `cd tools/e2e && bun run verify` passes.

Run one test at a time with `--grep` while working, and one complete run at the end. Every run opens a window on someone's screen: tell the person before launching, and read the result of one run before launching again.
