# Real-host E2E · Obsidian alpha

[tools/e2e](../../tools/e2e/) runs six Playwright tests against the shared Stylistic pane in **real Obsidian on Windows**. It is private tooling, not a dependency of a plugin. The host program is the browser. Do not install Playwright browsers.

## Run it

With the workspace dependencies installed, a standard per-user Obsidian installation and loopback port 41733 free, start in the repository root:

```bash
cd tools/e2e
bun run e2e:obsidian
bun run e2e:obsidian --grep scrollbars
```

The second command is an alternative to running everything. Give `--grep` any part of a test title from [pane.e2e.ts](../../tools/e2e/pane.e2e.ts). Neither CI nor hooks open Obsidian. `bun run verify` here only checks types.

| Title fragment | What it checks |
| --- | --- |
| `filter by category` | Counts across both groups, combined selections, clearing and recovery from an empty result |
| `selected filters` | One row and unchanged height with 1, 4 and 9 filters, arrows, Tab visibility, removal and «Todas» at 280 and 480 px |
| `wheel` | The list scrolls, not the document, including at the end and over settings at both widths |
| `accept and reject` | A filtered decision updates counts; only acceptance changes the editor and saved text |
| `inquiry` | A scrollable conversation with «Diferencias» open does not increase the document height |
| `scrollbars` | Native controls follow dark then light in the same open frame |

Read `dist/e2e/<run>/results.json` for durations and measurements (test annotations). Under `tests/` in that run are the theme screenshots and, for a failed pane test, the console, screenshot and Playwright trace. The first failure stops the run rather than opening another window. Rerun just that test with `--grep`.

## What runs, and what does not

- One worker opens one instance. A fresh profile and one synthetic note live in an ignored `dist/e2e/session-*` directory. The host reads the CDP endpoint only from that profile and checks the vault path before trusting it. It requests a minimized launch; it does not send global input.
- The host bundles the worktree's plugin directly into that vault. Only this copy points to the stand-in at `127.0.0.1:41733`, before any plugin code runs. The stand-in answers proof, availability, inquiries and feedback. No analysis, real provider, user vault, installed Hub or Word is needed.
- The host resets the editor, saved review, theme and width and reopens the pane inside the same window before each test. The worker releases its browser connection, owned process and server on teardown. Scratch directories stay on disk with the local evidence.
- Playwright already provides locators, waits, fixtures, traces, reports and selection by name. The proposed page facade, custom suite runner, general Hub API and combinations of every width and theme were dropped. Only the row and wheel cases vary width; only the scrollbar test changes theme.
- A future Word WebView2 host would provide the [fixture](../../tools/e2e/fixture.ts) with a Playwright page, reset returning its main frame, theme and width controls, and live and saved document text. It must prepare a disposable document and review from the same cards, serve the pane and stand-in over the required origin, isolate its own Word process and clean up its registration. Legacy MSHTML has no Playwright frame and is outside this alpha.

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
- Readiness differs by host: Word needs three fresh signals; Obsidian needs CDP, trust, a clean plugin enable and frame readiness; legacy needs `ReadyState` plus `h_ready()`.
- Coverage differs: Word and Obsidian exercised the Hub with a token; legacy had no token, so its Hub routes were source-inferred and its request log stayed empty.

**Not proven**

- Word: real Word 2016; the splitter's real minimum width (280 px was checked only by CDP viewport emulation); dark theme in Word; real Hub streaming/progress/stop/retry/quota/network failures; real user documents; multi-document/multi-window; discard-all/undo/close-review flows; installed add-in coexistence; real screen-reader speech; the four-span remove+add diff case.
- Obsidian: the 390 px case in the real host (280/320/480 were run); real Hub/model replies; other Obsidian versions/platforms; why availability needed a clean plugin enable/disable; the 400 px height test needed a Win32 resize workaround.
- Word legacy: real Word 2016/2019 task pane, Office.js runtime, tracked changes/comments and resolve; real Hub network/auth; real OS keyboard/wheel/IME input (DOM focus and `scrollTop` were used); why the open panel measured 231 px at 320 px vs 257 px in the artboard header; console API output (only `window.onerror` was visible); automated foreground or residue checks.
