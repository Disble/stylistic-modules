# Real-host E2E

Test the Stylistic pane inside **real Obsidian and real desktop Word**, on Windows, with Playwright. The library opens the program with its own profile and synthetic text, gives your test the pane, and closes what it opened.

```ts
test('rejecting a card takes it out of the review list', async ({ pane }) => {
  await pane.locator('[data-action="reject"]').first().click()
  await expect(pane.getByTestId('results-list-active').locator('li[data-suggestion-id]')).toHaveCount(23)
})
```

The same test runs in both programs.

## Start here

| I want to | Read |
| --- | --- |
| Run the tests for the first time | [Getting started](getting-started.md) |
| Add or change a test | [Writing tests](writing-tests.md) |
| Look up a command, fixture, variable or output file | [Reference](reference.md) |
| Fix a run that fails to start or behaves oddly | [Troubleshooting](troubleshooting.md) |
| Change the library itself | [How it works](internals.md) |

## When to use it

Use it for what only the real program shows: layout, scrolling, native controls, the theme, and the document or note really changing. Logic belongs in each plugin's unit tests, which are faster and run in CI.

## What is covered

| Program | Covered | Last complete run |
| --- | --- | --- |
| Obsidian | Shared pane, filters, accept and reject, inquiries, live theme | 7 passed in 22.3 s (2027-01-01) |
| Word (WebView2) | The same tests, except the live theme, which skips | 5 passed, 1 skipped in 1.6 min, before the «Por revisar» test was added; that flow passed on its own on 2027-01-01 |
| Word before 2024 | Not covered: it has no Playwright frame | [Manual notes](word-legacy.md) |

This is a private alpha that lives in this repository. The tests never run in CI or in commit hooks, because they open real programs on the screen; CI only type-checks the workspace with the root `bun run verify`.

## Background

Notes from the manual checks that came before the library: [Word](word.md), [Obsidian](obsidian.md), [Word before 2024](word-legacy.md) and [driving Word on Windows](../word-automation-windows.md).
