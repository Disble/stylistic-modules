# Reference

Commands, fixtures, selectors, synthetic data, the stand-in Hub, variables, output files and ports. Start with [Getting started](getting-started.md).

## Commands

Run from `tools/e2e` unless noted.

| Command | What it does |
| --- | --- |
| `bun install` (repository root) | Installs workspace dependencies, including the library and plugins. Run once. |
| `bun run e2e:obsidian` | Runs `playwright test --project=obsidian`: every test in Obsidian. |
| `bun run e2e:word` | Runs every test in Word. Builds the pane and lab bundles first, then opens Word. |
| `bun run e2e:obsidian --grep 'Por revisar'` | Runs only tests whose title contains the text. Works the same with `e2e:word`. |
| `bun run e2e:obsidian --list` | Lists the tests that would run and opens no program. Works the same with `e2e:word`. |
| `bun run verify` | Type-checks the library (`bun check`). |
| `bun test ./plugin-root.test.ts` | Runs the Bun tests for `STYLISTIC_E2E_PLUGIN_ROOT` path validation. Opens no host. |
| `bunx playwright show-trace <trace.zip>` | Opens a saved failure trace. |

The run uses one worker, so tests run one at a time and each project opens one window. `maxFailures: 1` stops the run at the first failure; fix it and rerun only that test with `--grep`. A test times out after 30 seconds; a Word test after 180 seconds, with a 15 second `expect` timeout. Host startup has its own 300 second timeout.

## Pane and host

Both fixtures come from `tools/e2e/fixture.ts`.

| Member | What it is | Obsidian | Word |
| --- | --- | --- | --- |
| `pane` | The pane `Frame` after `host.reset()`, with console and page-error capture and a trace. Pass: `success.png`. Failure: `console.txt`, `failure.png`, `trace.zip`. | Same | Same |
| `host` | The program and its stand-in Hub, one per worker. | Same | Same |
| `host.page` | Playwright `Page` of the host program. | Obsidian window page | Lab WebView2 page served at `https://localhost:3012/taskpane.html` |
| `host.reset()` | Clears the synthetic state, reopens the pane, sets width to 320 px and returns the pane `Frame`. | Restores editor text, sets theme light, rewrites the saved review, disables and enables the plugin, reopens the pane. | Clears the review ledger, tracked changes and content controls, then seeds the document and 60 cards again, saves, and loads the pane in the same window. |
| `host.theme('light' \| 'dark')` | Switches the theme. | Changes the Obsidian theme and waits for the matching `body.theme-*` class. | Skips the whole test: Word reads `Office.context.officeTheme` only at startup. |
| `host.width(px)` | Sets the pane width in pixels. | Resizes the right split and waits for the frame width. | Emulates the width over CDP, not the Word splitter; adds an `emulated width` annotation. |
| `host.text()` | Current text. | Editor value. | Original view from the live document body: insertions removed, deletions kept, paragraphs joined with a newline. |
| `host.savedText()` | Saved text on disk. | Reads the vault note with Windows line endings normalized to `\n`. | Saves the document, then reads `word/document.xml` from the docx in the same original view. |

## Selectors

All of these live in `packages/ui/src/taskpane/components`. Use them with `pane.getByTestId(...)` or `pane.locator(...)`. Do not select by visible copy.

| Selector | What it selects |
| --- | --- |
| `results-panel` | The results panel root. |
| `results-summary-chips` | The row with the filter trigger and the selected filters. |
| `results-filters-trigger` | The button that opens and closes the filter panel; it shows the number of selected filters. |
| `results-filter-panel` | The open filter panel. |
| `results-filter-option-categories-all` | Category option «Todas». |
| `results-filter-option-categories-<key>` | Category option for `estilo`, `puntuacion`, `lexico`, `gramatica`, `tipografia` or `ortografia`. |
| `results-filter-option-states-all` | State option «Todas». |
| `results-filter-option-states-<key>` | State option for `pending`, `accepted`, `rejected` or `failed`. `failed` is the fixture's `not-applied` state. |
| `results-filters-clear` | Button that clears every selected filter. |
| `results-filter-default` | The «Todas» chip shown when no filter is selected. |
| `results-filter-selected-row` | Row holding the selected filter chips. |
| `results-filter-rail-viewport` | Scrollable viewport of that row. |
| `results-filter-rail-prev`, `results-filter-rail-next` | Arrow buttons that scroll the chip row. |
| `results-remove-filter-<group>-<value>` | Removal button on a selected chip; `group` is `categories` or `states`. |
| `results-empty` | Message shown when the filter leaves no cards. |
| `results-filter-empty-clear` | Button in the empty result that clears the filter. |
| `results-list-active` | List of cards in «Por revisar». |
| `results-list-processed` | List of cards in «Revisadas». |
| `results-list-failed` | List of cards in «No aplicadas». |
| `results-section-count-active`, `results-section-count-processed`, `results-section-count-failed` | Number in each section title. |
| `results-discard-all` | Button in the «No aplicadas» section that discards all failed cards. |
| `li[data-suggestion-id]` | A card row; `data-suggestion-id` is the card id. |
| `data-card-state` | Attribute on a card row with its visual state, for example `accepted` or `rejected`. |
| `[data-action="accept"]`, `[data-action="reject"]` | Card buttons that accept or reject a suggestion. |
| `[data-action="discard"]`, `[data-action="inquire"]` | Card buttons that discard a failed card or open an inquiry. |
| `[data-action="edit"]`, `[data-action="save-proposal"]`, `[data-action="cancel-edit"]`, `[data-action="restore-proposal"]` | Card buttons for editing a proposal. |
| `open-settings-button` | Button that opens settings. |
| `inquiry-question`, `inquiry-send`, `inquiry-stop`, `inquiry-model` | Inquiry composer controls. |
| `inquiry-answer` | One inquiry answer. |
| `inquiry-differences-toggle`, `inquiry-differences` | Toggle and body of an alternative's differences. |
| role `log` | The scrollable inquiry conversation. |

## Synthetic data

`tools/e2e/suggestions.ts` builds the 60 cards. Counts per category and fixture state:

| Category key | pending | accepted | rejected | not-applied | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| `estilo` | 5 | 2 | 2 | 2 | 11 |
| `puntuacion` | 4 | 2 | 0 | 1 | 7 |
| `lexico` | 4 | 2 | 2 | 2 | 10 |
| `gramatica` | 4 | 2 | 2 | 1 | 9 |
| `tipografia` | 3 | 2 | 2 | 0 | 7 |
| `ortografia` | 3 | 2 | 2 | 2 | 9 |
| `coherencia` (unknown category) | 1 | 0 | 2 | 4 | 7 |
| **Total** | **24** | **12** | **12** | **12** | **60** |

- The fixture state `not-applied` maps to the filter state `failed`.
- `coherencia` is not a known category: its cards count in the totals and state filters, and it has no category chip.
- Zero cells: `puntuacion` with `rejected`, `tipografia` with `not-applied`, `coherencia` with `accepted`.
- `documentText` is the 24 pending contexts joined with a newline, in fixture order.
- Ids are `c0de0000000000NN`, anchors are `palabraNN`, proposed text is `correcciónNN`, with `NN` running from `01` to `60` across the pending, accepted, rejected and not-applied blocks in that order. Pending cards are `01` to `24`.
- Every pending card is seeded into Word as a real tracked-change wrapper; the other states are recorded in the review ledger.

## Stand-in Hub

`tools/e2e/hub.ts` serves a synthetic Hub on loopback. Obsidian uses `http://127.0.0.1:41733`; Word serves the same routes from its HTTPS site at `https://localhost:3012`. It answers only these requests:

| Request | Response |
| --- | --- |
| `GET /hub-proof?module=stylistic-obsidian&nonce=<64 hex>` | `{ "proof": "<HMAC-SHA256 of 'hub-proof:<nonce>' with the synthetic token>" }`. Any other module or nonce falls through to 404. Obsidian's proof route; the Word site does not serve it. |
| `GET /api/v1/inquiries/availability` | `{ "available": true, "progress": false, "alternatives": true, "proposalText": true }` |
| `POST /api/v1/inquiries` | A fixed synthetic answer with `threadId: "synthetic"`, empty `sources` and `activity`, `elapsedMs: 10`, and two alternatives («Más breve», «Más formal»). |
| `POST /api/v1/feedback` | `{ "ok": true }` |
| Anything else | `404` |

The token is fixed in the library (`synthetic-e2e-only`). For Obsidian it is written into the synthetic vault's `data.json` so the proof matches; for Word it is injected into `taskpane.html` as a meta tag.

The stand-in cannot run an analysis: there is no analysis route. The cards and the document come from the synthetic seed in `suggestions.ts`, written by the host reset.

## Environment variables

Set these in `tools/e2e/.env`, which Bun loads when a script runs from that directory. That file is ignored by Git. Use paths only; never put the certificate or key contents in it.

| Variable | Default | Used by |
| --- | --- | --- |
| `STYLISTIC_E2E_OBSIDIAN` | `%LOCALAPPDATA%/Programs/Obsidian/Obsidian.exe` | Obsidian launch. A missing file stops the run with `STYLISTIC_E2E_OBSIDIAN: file not found: ...`. |
| `STYLISTIC_E2E_WORD` | `C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE` | Word launch script. |
| `STYLISTIC_E2E_TLS_CERT` | `%USERPROFILE%/.office-addin-dev-certs/localhost.crt` | Word HTTPS site. Read in place; a missing or expired certificate stops the run before launch. |
| `STYLISTIC_E2E_TLS_KEY` | `%USERPROFILE%/.office-addin-dev-certs/localhost.key` | Word HTTPS site. Read in place, never printed. |
| `STYLISTIC_E2E_PLUGIN_ROOT` | unset: this worktree's `plugins/` | Both hosts. Absolute path to the root of another `stylistic-modules` checkout. Needs `plugins/<name>/node_modules`, `package.json`, and for Word `tsconfig.json`. Nothing is written there. |
| `STYLISTIC_E2E_RUN` | unset: current timestamp in milliseconds | Output directory name under `dist/e2e/`. Digits only; anything else throws `Invalid run id`. |

Example `tools/e2e/.env`:

```dotenv
STYLISTIC_E2E_OBSIDIAN="$LOCALAPPDATA/Programs/Obsidian/Obsidian.exe"
STYLISTIC_E2E_WORD="$ProgramFiles/Microsoft Office/root/Office16/WINWORD.EXE"
STYLISTIC_E2E_TLS_CERT=$USERPROFILE/.office-addin-dev-certs/localhost.crt
STYLISTIC_E2E_TLS_KEY=$USERPROFILE/.office-addin-dev-certs/localhost.key
# STYLISTIC_E2E_PLUGIN_ROOT=D:/path/to/other/checkout
```

## Output files

Everything stays under `dist/e2e/`, which is ignored by Git.

| Path | What it holds |
| --- | --- |
| `dist/e2e/<run>/results.json` | Playwright report: test statuses, durations, errors and annotations (`record()` figures, `emulated width`). |
| `dist/e2e/<run>/tests/<host>/startup.log` | Timestamped startup log for `obsidian` or `word`: worker steps, host output, page console and page errors. |
| `dist/e2e/<run>/tests/<test>/success.png` | Screenshot the `pane` fixture saves when the test passes. |
| `dist/e2e/<run>/tests/<test>/failure.png` | Page screenshot on failure. |
| `dist/e2e/<run>/tests/<test>/console.txt` | Page console and page errors on failure. |
| `dist/e2e/<run>/tests/<test>/trace.zip` | Playwright trace on failure; open with `bunx playwright show-trace`. |
| `dist/e2e/<run>/tests/<test>/attachments/` | Copies Playwright attached to the test (`success`, `failure`, `console`, `trace`, theme screenshots). |
| `dist/e2e/<run>/tests/<test>/<name>.png` | Extra screenshots written with `info.outputPath(...)`, such as `dark.png` and `light.png`. |
| `dist/e2e/word/logs/one-window.log` | Word launch log: baseline PIDs, launch time, race state, `OAlerts` activations, button, transitions. |
| `dist/e2e/word/logs/access.log`, `api.log`, `lab.log` | Request and lab logs of the Word HTTPS site. |
| `dist/e2e/word/logs/lab-seed.log`, `lab-reset.log` | Output of the setup page for seed and reset, including `ACTION seed PASS` or `ACTION seed FAIL`. |
| `dist/e2e/word/logs/button-stop.log` | Cleanup log of the stop script. |
| `dist/e2e/word/logs/build-pane.log`, `build-setup.log` | Webpack output of the two Word builds. |
| `dist/e2e/word/logs/startup.png` | Screenshot of the lab Word window when launch fails while the window exists. |
| `dist/e2e/word/logs/word.pid` | PID of the Word process owned by the current run. |
| `dist/e2e/word/pane/`, `dist/e2e/word/lab/`, `dist/e2e/word/run/` | Built pane, lab bundles, and the scratch document `category-filters-check.docx`. |
| `dist/e2e/session-*/` | Obsidian's temporary profile and vault for a run. Left on disk. |

`<test>` is the per-test directory Playwright names from the test title and project.

## Ports

| Port | Used by | Notes |
| --- | --- | --- |
| 41733 | Obsidian stand-in Hub | `http://127.0.0.1:41733`. Must be free. |
| 3012 | Word stand-in Hub and pane server | `https://localhost:3012`. Must be free. |
| 41730–41732 | Installed Hub | Never touched by the library. Also refused as a CDP port. |
| Random free port | Word lab WebView2 CDP | Chosen by the library, avoiding 3012 and 41730–41733. |
| Chosen by Obsidian | Isolated Obsidian CDP | `--remote-debugging-port=0`; read from the profile's `DevToolsActivePort` and refused if 41730–41732. |
