# Real-host E2E · Obsidian and Word alpha

[tools/e2e](../../tools/e2e/) runs one Playwright suite against the shared Stylistic pane in **Obsidian or Word WebView2 on Windows**. It is private tooling, not a dependency of a plugin. The host program is the browser. Do not install Playwright browsers.

## State of each host

| Host | Suite result in this worktree | How it runs |
| --- | --- | --- |
| Obsidian | 6 passed in 17.8 s | One isolated profile and vault; the worktree plugin bundle is pointed at the shared stand-in Hub |
| Word | 5 passed, 1 skipped (theme) in 1.6 min, including about 35 s of builds | One Word window opened by the scripts under [tools/e2e/word](../../tools/e2e/word/); one standard run for all six tests; the theme test skips because Word reads `Office.context.officeTheme` only at startup |

The Word host replaced the earlier `tools/e2e` Word approach (`word.ts` was replaced in place). It wraps the scripts already proven in real Word; it does not keep a second implementation.

## Run it

Install the workspace dependencies and choose a host. Leave its loopback port free: 41733 for Obsidian, 3012 for Word. From the repository root:

```bash
cd tools/e2e
bun run e2e:obsidian
bun run e2e:obsidian --grep scrollbars
bun run e2e:word
bun run e2e:word --grep 'accept and reject'
```

The commands with `--grep` run only the named test. Give `--grep` any part of a test title from [pane.e2e.ts](../../tools/e2e/pane.e2e.ts). Neither CI nor hooks open either program. `bun run verify` here only checks types.

| Title fragment | What it checks |
| --- | --- |
| `filter by category` | Counts across both groups, combined selections, clearing and recovery from an empty result |
| `selected filters` | One row and unchanged height with 1, 4 and 9 filters, arrows, Tab visibility, removal and «Todas» at 280 and 480 px |
| `wheel` | The list scrolls, not the document, including at the end and over settings at both widths |
| `accept and reject` | A filtered decision updates counts; only acceptance changes the editor and saved text |
| `inquiry` | A scrollable conversation with «Diferencias» open does not increase the document height |
| `scrollbars` | Native controls follow dark then light in the same open frame (Word skips it) |

Read `dist/e2e/<run>/results.json` for durations and measurements (test annotations). Under `tests/` in that run are the theme screenshots, `success.png` attached for each passed pane test and, for a failed pane test, the console, screenshot and Playwright trace. The first failure stops the run rather than opening another window. Rerun just that test with `--grep`.

## Optional paths

The standard locations need no configuration. If your paths differ, copy the relevant lines below into `tools/e2e/.env` and edit the paths. `bun run` loads that file automatically. Use paths only, never key contents.

| Variable | Windows default |
| --- | --- |
| `STYLISTIC_E2E_TLS_CERT` | `%USERPROFILE%/.office-addin-dev-certs/localhost.crt` |
| `STYLISTIC_E2E_TLS_KEY` | `%USERPROFILE%/.office-addin-dev-certs/localhost.key` |
| `STYLISTIC_E2E_WORD` | `%ProgramFiles%/Microsoft Office/root/Office16/WINWORD.EXE` |
| `STYLISTIC_E2E_OBSIDIAN` | `%LOCALAPPDATA%/Programs/Obsidian/Obsidian.exe` |
| `STYLISTIC_E2E_PLUGIN_ROOT` | unset: this worktree's plugins |

`STYLISTIC_E2E_PLUGIN_ROOT` is the absolute root of another trusted local `stylistic-modules` checkout. Only plugin code and its dependencies (including the Word setup sources through webpack aliases, its loaders, dependencies and `tsconfig.json`) come from that checkout; the harness, scripts, tests and outputs stay in this worktree. The target needs installed plugin dependencies and is never written to or installed into. An invalid or incomplete target fails clearly before any host launches. Omit the variable to test this worktree's plugins as before.

```dotenv
STYLISTIC_E2E_TLS_CERT=$USERPROFILE/.office-addin-dev-certs/localhost.crt
STYLISTIC_E2E_TLS_KEY=$USERPROFILE/.office-addin-dev-certs/localhost.key
STYLISTIC_E2E_WORD="$ProgramFiles/Microsoft Office/root/Office16/WINWORD.EXE"
STYLISTIC_E2E_OBSIDIAN="$LOCALAPPDATA/Programs/Obsidian/Obsidian.exe"
```

## Word host

### Prerequisites and safety

Use desktop Word with WebView2, WordApi 1.6 and a trusted Office development certificate. Node serves the pane and stands in for the Hub at `https://localhost:3012` using the certificate and key in place. If either file is missing or expired, the run stops before registration. The tests never install or renew certificates.

The launch script requires no `WINWORD.EXE` already running (cold start): it records baseline PIDs and refuses to launch if any exist, leaving the user's Word alone. It copies `.claude/skills/word-automation/assets/word-template.docx` to the ignored scratch document, checks the template hash before and after, patches the copy with `embed-lab-pane-visible.py` (visible task pane), registers the single lab manifest under `HKCU\Software\Microsoft\Office\16.0\WEF\Developer`, starts **one** Word with `/x`, and verifies its own PID and document. The fixed lab GUID `9e9b0fbe-a432-48ec-b9b0-bb413072c236` is checked absent before registration and removed after; its manifest keeps version `1.0.0.0` to match the template's developer reference. Cleanup closes only the owned Word through `BindToMoniker` with a `FullName` check, waits, force-stops only that PID if needed, clears `~$` locks and removes the lab registry value. Node always runs the stop script in `finally` and requires it to report `lab manifest registered after cleanup: False`. All eight development launches in this worktree ended with no Word, no listener on 3012/41733/9417 and only the two baseline registry values.

The pane uses Office's normal WebView2 folder and network, as the real add-in does. The lab pane calls only localhost and downloads public Office.js from `appsforoffice.microsoft.com` (with the Microsoft Ajax fallback from `ajax.aspnetcdn.com`). Document text, user data and Hub calls stay local.

### Build and serving

Before launching Word, the worker builds the production pane and the lab setup/host bundles with the plugin's own webpack into the ignored `dist/e2e/word/{pane,lab}` (about 35 s; logs in `dist/e2e/word/logs/build-*.log`). The pane and the setup sources, loaders and `tsconfig.json` come from the selected plugin checkout (`STYLISTIC_E2E_PLUGIN_ROOT` when set, otherwise this worktree); the outputs stay here. The HTTPS site extends the shared [Hub](../../tools/e2e/hub.ts), which still answers every `/api/v1/*` route and `/hub-proof`; the Word site only adds static serving, the waiting/seed pages, request logs and the `/lab-*` signals. It injects the library's token meta tag into `taskpane.html` and serves the host helper that reads OOXML.

Seeding and resetting run the plugin's own code (`WordAdapter`, `applyAnalysisSuggestions`, `ReviewLedgerRepository` and the Word ledger/artifact adapters) in a lab page. It inserts the 24 pending contexts from [suggestions.ts](../../tools/e2e/suggestions.ts), applies 24 real pending wrappers, records the 60-entry ledger from the shared fixture (24 pending, 12 accepted, 12 rejected, 12 not-applied), saves, and verifies 48 content controls (24 wrappers), restore state and counts before reporting `ACTION seed PASS`.

### The startup race and how the library deals with it

On this machine Word sometimes activates the installed Stylistic add-in (`5d0c6b1e-…`) before the lab add-in (`9e9b0fbe-…`). When the installed add-in wins, the lab task pane can die and Word may log `Add-in Error` with `0x8004308D`. In the history before integration this happened in 6 of 16 logged race launches (installed first 37.5 %, lab first 62.5 %); a lost race does not mean a bad manifest.

The launch script reads the `OAlerts` activation order from the launch time. A lost race is installed first (or an `Add-in Error`), with a fallback of no page 8 s after lab activation. It then waits up to 30 s for the lab ribbon button `Stylistic local check` inside its own Word window, invokes it through UI Automation without waiting for “Loading Add-ins” to disappear, and waits up to 20 s for the page request. In this worktree's eight verification launches, 4 won and 4 lost; the ribbon button rescued all 4 losses, and two losses never happened without rescue. If a run loses the race and the button still fails to open the page, it stops and reports rather than trying variants.

While seeding is armed, `/taskpane.html` serves a harmless waiting shell that only polls `/lab-seed-start`. A page that briefly loads before a lost race dies cannot touch the document. After the race is resolved, the launcher signals `/lab-seed-start`; the waiting shell loads `setup.js`, seeds the blank document, posts `/lab-log?action=seed`, polls `/lab-next` and then navigates to the real `/taskpane.html` in the same pane. The launcher waits for the fresh pane request, the fresh `GET /api/v1/inquiries/availability` call, the CDP page target titled `Stylistic`, and then exits `0` leaving the window open.

### What reset does per test

The worker opens Word once. `host.reset()` runs before every test without reopening Word:

1. Arms reset mode on the site and navigates the same pane to `/taskpane.html?reset=<stamp>`, which serves the waiting shell.
2. Starts the shell; it loads `setup.js`, which finds `reset` in the URL.
3. The reset page clears the review ledger through `ReviewLedgerRepository.clear()`, turns track changes off, rejects all tracked changes, deletes all content controls, clears the body and verifies the body, controls and tracked changes are empty.
4. It then runs the same seed path as launch (insert paragraphs, apply 24 pending suggestions, record the 60-entry ledger and resolutions, save) and reports `ACTION seed PASS`.
5. The shell navigates to `/taskpane.html`; the real pane restores the fresh ledger. The host waits for 60 cards and the inquiry action, resets the CDP width to 320 and returns the frame.

The complete Word run proved this across document-changing tests: `accept and reject` changed the document (accept first suggestion, reject second), the next reset reported `ACTION seed PASS`, and `inquiry` started from 60 fresh cards and passed. All six resets in the complete run reported `ACTION seed PASS` (full text in `dist/e2e/word/logs/lab-reset.log`, each action in `lab.log`).

The same shared tests run unchanged. `text()` and `savedText()` use Word's OOXML original view (remove `w:ins`, keep `w:t` and `w:delText`), from live `body.getOoxml()` and from the saved docx respectively. Width remains CDP emulation, annotated as `emulated width` (`320/280/480px (CDP, not the Word splitter)`). Word reads `Office.context.officeTheme` only at startup, so the live theme test skips with that reason rather than changing the user's Office settings. Word pane heights are 609 px in the 320 px emulated width versus 735 px in Obsidian; card counts, filter figures, row heights and scroll extents otherwise match.

### Diagnostics

`dist/e2e/word/logs/` keeps the launch log (`one-window.log`: baseline, launch time, race state, OAlerts activation order, button invocation, one-window timestamps), `access.log`, `api.log`, `lab.log`, `lab-seed.log`, `lab-reset.log`, `button-stop.log`, `build-*.log` and, when a launch fails while the window exists, `startup.png`. The Playwright run also keeps `tests/word/startup.log` with timestamped worker/script output. Startup failure throws with the log paths instead of attaching Playwright; a pane test failure keeps console, screenshot and trace.

## Obsidian and shared tooling

- One worker opens one Obsidian instance. A fresh profile and one synthetic note live in an ignored `dist/e2e/session-*` directory. The host reads the CDP endpoint only from that profile and checks the vault path before trusting it. It requests a minimized launch; it does not send global input.
- The host bundles the selected plugin checkout directly into that vault. Only this copy points to the stand-in at `127.0.0.1:41733`, before any plugin code runs. The stand-in answers proof, availability, inquiries and feedback. No analysis, real provider, user vault, installed Hub or Word is needed.
- The host resets the editor, saved review, theme and width and reopens the pane inside the same window before each test. The worker releases its browser connection, owned process and server on teardown. Scratch directories stay on disk with the local evidence.
- `tools/e2e/word/` holds the proven Word scripts and lab files: `launch-one-window.ps1`, `stop-word-button.ps1`, `word-button-common.ps1`, `embed-lab-pane-visible.py`, `manifest.xml`, `setup.ts`, `setup.html`, `host.ts` and `webpack.setup.config.cjs`. `tools/e2e/startup.ts` stays shared with Obsidian for file checks and logs.
- Playwright already provides locators, waits, fixtures, traces, reports and selection by name. The proposed page facade, custom suite runner, general Hub API and combinations of every width and theme were dropped. Only the row and wheel cases vary width; only the scrollbar test changes theme.
- Both hosts give the [fixture](../../tools/e2e/fixture.ts) a Playwright Frame, not a wrapper. The fixture starts tracing on the attached CDP context and saves the trace on failure. Legacy MSHTML has no Playwright frame and is outside this alpha.

## Notes

- [Word task pane](word.md)
- [Obsidian plugin](obsidian.md)
- [Word before 2024 (mshtml)](word-legacy.md)
- [Driving Word on Windows](../word-automation-windows.md)

## Historical comparison of the manual checks

These are the original manual runs, not a list of features implemented by the alpha. The alpha uses the Obsidian counts (60 cards including one unknown category and deliberate zero cells).

| Topic | Word | Obsidian | Word legacy |
|---|---|---|---|
| Hub position | HTTPS `localhost:3012`, also serves the pane | HTTP `127.0.0.1:41733`, separate origin | In-page `FakeXHR`, `file://`, no port |
| Token | Meta tag injected in `taskpane.html`; value not checked | `data.json` token must match the HMAC proof | None in this run |
| Proof | None | `GET /hub-proof` HMAC before body requests | Not exercised |
| Route to Hub | `location.origin + /api/v1` | Runtime rewrite of hardcoded `41732` to `41733` | None; route shapes source-inferred |
| Cards | 61 (39 pending, 6 accepted, 6 rejected, 10 failed) | 60 (24 pending, 12 accepted, 12 rejected, 12 not applied) | 60 (22 pending, 13 accepted, 12 rejected, 13 failed) |
| Unknown category | `Categoría desconocida` (1 pending) | `coherencia` | `Cohesión` |
| Ids | `c0ffee0000000001` … | `c0de000000000001` … | `syn01` … |
| Zero cells | Tipografía + No aplicadas | Puntuación/Rechazadas, Tipografía/No aplicadas, coherencia/Aceptadas | Tipografía/Rechazadas, Puntuación/Aceptadas |
| Special cases | Every pending entry needs a real Word wrapper | Two pending cards are comment-only | Minimal OOXML package for resolve |

- **Settled**: one route set under `/api/v1` plus `/hub-proof` for Obsidian; one request log; optional HTTPS; CORS always; token checked only where the host requires proof. Responses accept the superset of fields: availability flags with optional `models`/`defaultModel`, inquiry `threadId/answer/sources/alternatives/activity/elapsedMs`, `preferences` with max length, `feedback` and `diagnostics/apply-failures` returning `{ok:true}`. The Word pane needs same-origin static serving; Obsidian needs the runtime rewrite.
- **Named, not settled**: the exact card matrix, ids and unknown-category label. The first version must pick one matrix and derive each host's seed from it. Constraints from all three: six known categories plus one unknown; at least one zero count cell; pending entries count in the total; Word needs a real wrapper for each pending entry.

Response differences still to normalize: Word answered status as `1.7.0` and preferences with `correctionInstructionsMaxLength: 4000`; Obsidian answered status as `1.15.0` and its preferences shape has no max length; Word answers progress routes because `progress:false` was announced; Obsidian did not exercise progress; legacy exercised none of these.

## Original cross-host safety checklist

- [ ] Record baseline PIDs of the user's Word/Obsidian before launch. Never focus, close, resize, read or automate them.
- [ ] Never open the user's document, vault, notes or settings. Work on a copy or a synthetic vault under the ignored work dir.
- [ ] Hash the template before and after copying; assert it did not change.
- [ ] Launch only your own process: Word with `/x "<copy>"`; Obsidian with its own `--user-data-dir` and tracked PID. Never use `GetActiveObject`.
- [ ] Never touch the installed Hub ports `41730–41732`, its files or its registrations. Serve the stand-in on loopback on another port.
- [ ] Do not call the real network or model. Block external DNS for Obsidian; for legacy use `file://` with no port.
- [ ] Assert the lab manifest/registry value is absent before writing. Write only that value and remove only that value in cleanup.
- [ ] Close only the owned process: Word via `BindToMoniker` + `FullName` check + `Close(0)`/`Quit(0)`; force-stop only that PID. Obsidian: kill only the tracked PID tree.
- [ ] Clean in `finally`/`afterEach`: close process, remove manifest, stop server, remove `~$` locks with retries, remove scratch profiles, verify no listener/PID/registry residue.
- [ ] No global mouse/keyboard, no `SendKeys`, no foreground activation, no blind `WindowFromPoint` or synthetic drags. Select CDP pages by the lab URL, never `pages()[0]`.
- [ ] Guard analysis clicks: never click analyze on the whole document; use a small selection.
- [ ] Use unique scratch names to avoid Word recovery prompts. Remove only your own `DocumentRecovery` subkeys if a force-stop leaves one.
- [ ] Record the foreground window handle before and after opening/actions and fail if it changed (not done in the legacy run; required in the library).

## Original requirements from the manual checks

- **Run one check by name**. Do not rerun the whole suite to get one missing check.
- **Reset state without reopening the program**: reload fixtures/reviews, reset filters, theme, width, focus and scroll; for Obsidian, disable/enable the plugin and re-install the redirect in the open window.
- **Record every figure from the first run**. The Obsidian suite was run whole three times for two missing figures; capture every measurement and screenshot the acceptance checks need on the first pass.
- **One open window for all checks**. Launch the host and its profile once, reuse it, and close it at the end.
- **Read-only pass first**: take the clean screenshots and layout figures before any mutating accept/reject/inquiry test.
- **Wait on signals**, not fixed sleeps: fresh pane request, fresh availability call, live CDP target, plugin/frame ready, resolution state, autosave.
- **Reset scroll before screenshots** and assert screenshots are non-blank and change between states.
- **Separate shared tests from host quirks**: shared tests use `data-testid` and semantic roles, never Spanish copy labels as selectors.

## Disagreements and open questions

**Disagreements between the notes**

- The three fixture matrices, ids, unknown-category labels and zero cells differ (table above). The Hub transports and token rules also differ.
- The driver shapes differed: Word proposed `launch` + `cleanup`; Obsidian proposed a `HostSession` with `frame`/`setTheme`/`setPaneWidth`; legacy proposed `open` + `HostSession`/`HostPage`. The merged interface above is a proposal, not a tested design.
- Readiness differs by host: Word needs the fresh pane request, availability call and CDP target after the race/button; Obsidian needs CDP, trust, a clean plugin enable and frame readiness; legacy needs `ReadyState` plus `h_ready()`.
- Coverage differs: Word and Obsidian exercised the Hub with a token; legacy had no token, so its Hub routes were source-inferred and its request log stayed empty.

**Not proven**

- Word: real Word 2016; the splitter's real minimum width (280 px was checked only by CDP viewport emulation); dark theme in Word; real Hub streaming/progress/stop/retry/quota/network failures; real user documents; multi-document/multi-window; discard-all/undo/close-review flows; installed add-in coexistence beyond the startup race; real screen-reader speech; the four-span remove+add diff case.
- Obsidian: the 390 px case in the real host (280/320/480 were run); real Hub/model replies; other Obsidian versions/platforms; why availability needed a clean plugin enable/disable; the 400 px height test needed a Win32 resize workaround.
- Word legacy: real Word 2016/2019 task pane, Office.js runtime, tracked changes/comments and resolve; real Hub network/auth; real OS keyboard/wheel/IME input (DOM focus and `scrollTop` were used); why the open panel measured 231 px at 320 px vs 257 px in the artboard header; console API output (only `window.onerror` was visible); automated foreground or residue checks.
