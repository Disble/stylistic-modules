---
name: e2e-real-hosts
description: "Trigger: e2e, end-to-end, prueba end to end, probar en Word real, real-window check, shared pane or plugin UI in Obsidian or Word, filters, scrolling, theme, accept/reject. Run real-host tests."
license: Apache-2.0
metadata:
  author: disble
  version: "1.0"
---

# Real-host E2E

`tools/e2e` is a private Playwright suite that drives the shared Stylistic pane in real Obsidian and desktop Word (WebView2) on Windows. The host program is the browser: do not install Playwright browsers. Each run owns a stand-in Hub and synthetic note or document. The [README](../../../docs/e2e-real-hosts/README.md) holds the current state of each host.

## When to use it

Use it only for behaviour that the real program shows: layout, scrolling, native controls, live theme and the document or note really changing.

- Unit tests stay in each plugin.
- Older Word (mshtml) is not covered: [word-legacy.md](../../../docs/e2e-real-hosts/word-legacy.md).

## Commands

Install workspace dependencies once at the root. Then, from `tools/e2e`:

```bash
bun run e2e:obsidian
bun run e2e:obsidian --grep scrollbars
bun run e2e:word
bun run e2e:word --grep 'accept and reject'
bun run verify
```

- `--grep` runs only tests whose title contains the text. Titles and what each checks are in `pane.e2e.ts` and the [README](../../../docs/e2e-real-hosts/README.md).
- Set `STYLISTIC_E2E_PLUGIN_ROOT` to the absolute root of another trusted `stylistic-modules` checkout to run against its plugin code and dependencies without copying the suite. Harness, scripts and outputs stay in this worktree; an invalid target fails before launch. Omit it for this worktree.
- `bun run verify` here only type checks; the root `bun run verify` runs the same check.
- These tests never run in CI, root `verify` or commit hooks. Leave the host loopback port free: 41733 Obsidian, 3012 Word.
- Results and evidence stay in `dist/e2e/<run>/` (ignored by Git): `results.json` for durations and annotations, `tests/` for theme screenshots, `success.png` attached for each passed pane test and, on failure, console, screenshot and Playwright trace, and `tests/<host>/startup.log`. Word also keeps `dist/e2e/word-<GUID>/` (`word.log`, `startup.png`, `registration.json`); Obsidian keeps `dist/e2e/session-*`. The first failure stops the run; rerun just that test with `--grep`.
- Prerequisites and optional paths are in the [README](../../../docs/e2e-real-hosts/README.md).

## Add a test

Tests live in `tools/e2e/pane.e2e.ts` and run against both hosts. Keep program details out of tests: use pane `data-testid`s and roles, never Obsidian or Word APIs.

Example for `pane.e2e.ts` (imports and helpers are already at the top):

```ts
test('clearing a filter restores every card at a narrow width', async ({ pane, host }) => {
  await host.width(280)
  await pane.getByTestId('results-filters-trigger').click()
  await pane.getByTestId('results-filter-option-states-rejected').click()
  await expect(pane.locator('li[data-suggestion-id]')).toHaveCount(12)
  await pane.getByTestId('results-filters-clear').click()
  await expect(pane.locator('li[data-suggestion-id]')).toHaveCount(cards.length)
  await expect(pane.getByTestId('results-filters-clear')).toBeDisabled()
  await pane.getByTestId('results-filters-trigger').click()
  await expect(pane.getByTestId('results-filter-default')).toHaveText('Todas')
})
```

Fixtures from `tools/e2e/fixture.ts`:

- `pane`: the pane `Frame` after `host.reset()`, with console capture and tracing; a pass keeps `success.png` and a failure keeps `console.txt`, `failure.png` and `trace.zip`.
- `host`: worker-scoped host for the project (one window and stand-in Hub per worker).
  - `page`: host Playwright `Page`.
  - `reset()`: resets editor or note, review, theme and width, reopens the pane and returns its `Frame`.
  - `theme(value: 'light' | 'dark')`: switches the theme; Word skips because it gives its theme only at startup.
  - `width(px)`: sets the pane width; Word uses CDP emulation, not its splitter.
  - `text()`: current editor or document text.
  - `savedText()`: text saved on disk (the Obsidian note; for Word, saves and reads the docx original view).

Synthetic suggestions come from `tools/e2e/suggestions.ts`: `cards` (60 cards across seven categories and four states) and `documentText`. Assert against them instead of inventing data. Write the test first and see it fail for the right reason: the white scrollbar in Obsidian's dark theme was fixed that way.

## Working rules

- One test at a time while developing with `--grep`; one complete run at the end.
- Launch a run, read its result, and only then launch again; never rerun in a loop.
- A person is at the screen and repeated runs annoy them. Tell the person before a window opens.
- The same failure twice without a new idea: stop and report it.
- Wrap what works. If a script already opens a host or does a step, use it as it is instead of rewriting it; a rewrite loses everything the original knew.
- In Word, never unregister, disable or change the installed Stylistic add-in (`5d0c6b1e-…`).

## Safety

- Each host owns its profile, its process and synthetic documents under `dist/e2e`. Never touch the person's Word, Obsidian, vaults, settings or installed Hub (ports 41730–41732).
- Never open, copy or print the development key. `.env` files belong to the person and the guard refuses them: ask.
- The Word run reads the Office development certificate and key in place, so it needs the person's permission first. If an agent cannot run it, the parent does.

## Traps already paid for

| Symptom | Cause |
| --- | --- |
| Node's `spawn` of `powershell.exe` with `detached: true` exits 0 and runs nothing | Detached PowerShell never starts; launch attached and require `word.log`. |
| Word says “This add-in is no longer available” | The document's web extension reference version differs from the manifest; both need the same version. |
| Seeding stops at `getTrackedChanges` | Word's offline Office.js lacks it; use the hosted Office.js. |
| The live theme test cannot change Word | Word gives its theme only at startup; the test skips. |
| The commit gate rejects staged source | react-doctor refuses staged source while another `package.json` or `tsconfig.json` is changed and not staged; commit configuration first. |
| The Word run stops on the certificate | The Office development certificate expires (the current one on 2027-01-08); the person renews it. |
| The Word pane does not open, or closes at once, and `Add-in Error 0x8004308D` appears | Start-up race: Word loaded the installed Stylistic add-in before the lab one. The launch script reads the order from `OAlerts` and, if the race is lost, presses the lab ribbon button by UI Automation; the library always closes its own Word with `stop-word-button.ps1`. |

## Depth

- [README](../../../docs/e2e-real-hosts/README.md): commands, current state of each host, optional paths, limits.
- [Word notes](../../../docs/e2e-real-hosts/word.md) and [Obsidian notes](../../../docs/e2e-real-hosts/obsidian.md): the manual runs behind the library.
