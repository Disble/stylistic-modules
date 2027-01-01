# Real-host E2E alpha · Obsidian and Word

Prove and fix the white scrollbar in the dark pane without repeating a whole manual run.

## Specs

- S1. Private `tools/e2e` workspace. Use Playwright Test directly, including its Frame, fixtures, waits, traces and reports.
- S2. Own only the host, stand-in Hub, synthetic suggestions and cleanup, including on failure or interruption.
- S3. Keep program details behind the host fixture. Write tests against the shared pane.
- S4. One window per run. Reset before each test. Support `--grep` and consecutive runs.
- S5. Six tests: filter counts and empty results; selected row and keyboard; scroll containment; filtered accept/reject; inquiry differences; themed scrollbars. Only row and containment need 280 and 480 px.
- S6. Observe dark scrollbar failure in Obsidian before the fix. Follow live theme changes, cover both themes, add a unit test and retain before/after screenshots.
- S7. Isolated Obsidian profile and synthetic documents for both hosts under ignored `dist/e2e/`. Word uses Office’s normal WebView2 folder and network, as the real add-in does; the lab pane itself only calls localhost and downloads public Office.js scripts from `appsforoffice.microsoft.com` with the Microsoft Ajax fallback from `ajax.aspnetcdn.com`. Verify ownership before acting: the Word launcher requires no baseline `WINWORD.EXE` (cold start), records the owned `/x` PID, checks the template hash before and after copying its own synthetic document, and never touches the user’s Word/document, installed Hub, analysis or model. No document or user data leaves the lab.
- S8. Opt-in real runs only. Workspace `verify` only type checks.
- S9. Capture actual and expected values, screenshot and console on failure, and one set of measurements per run.
- S10. Run the same six pane tests through a Word host. Label emulated widths. Skip live theme switching when it would require changing the user's Office settings.
- S11. Add opt-in `e2e:word` alongside `e2e:obsidian`.
- S12. Own only a `/x` Word PID and its synthetic document; close only that process. Use the proven scripts under `tools/e2e/word/` with their fixed lab manifest GUID `9e9b0fbe-a432-48ec-b9b0-bb413072c236`: check that value is absent in `HKCU\Software\Microsoft\Office\16.0\WEF\Developer` before registration, register only that manifest (`tools/e2e/word/manifest.xml`, version `1.0.0.0` matching the template reference), and remove only that value after. The launcher logs the activation order and closes through `BindToMoniker` with a `FullName` check; Node always runs the stop script in `finally` and requires `lab manifest registered after cleanup: False`. Failure and interruption cleanup was exercised in the failed development launches (no Word, port or lab registration left); recovery of a stale fixed-ID registration from a hard-killed process was not implemented: the launcher refuses while the value exists.
- S13. Trace the actual CDP context on failure, preserve startup diagnostics and wait for the computed scheme before recording or capturing it.
- S14. Read the two executable paths and the Office TLS certificate and key paths from four optional environment variables. Default to the standard Windows locations. Use Bun’s optional .env loading and report missing files by variable and path before launch.

## Tasks

- T1. Obsidian alpha and scrollbar regression (S1–S9).
- T2. Word host and shared diagnostics (S10–S14).

## Log

- «Crees que podamos crear un miniframework sobre playwright con todo lo que están aprendiendo sobre automatizar pruebas end to end?»
- «estaba pensando desarrollar rápidamente una alfa de la lib e2e que hablamos [...] creo que tendría que ser un package nuevo»
- «parece desde mi punto de vista que está repitiendo las mismas pruebas una y otra vez»
- «podríamos validar este cambio menor con la nueva lib e2e»
- «de una vez word con astra y luego publicamos beta»
- «sí, necesita variables de entorno, que las creen»

### Real-Word history (local times -05:00; server logs in UTC)

- 2026-12-31 21:37–23:55 (UTC 2027-01-01 02:37–04:55) — startup race found in real Word 16.0.20625.20254 with branch `category-filters`: lab add-in `9e9b0fbe-…` first (10 wins) opened the pane; installed Stylistic `5d0c6b1e-…` first (6 losses) killed the pane, once with `Add-in Error 0x8004308D` (23:55; installed 23:55:44.865, lab 23:55:44.955, errors at 23:55:44.974/45.037). The first script bug was fixed here: a lost race is detected from the OAlerts activation order (installed before lab, with an 8 s no-page fallback), not only from `Add-in Error` (the 00:19:04 loss had none), and the lab ribbon button is invoked without waiting for “Loading Add-ins” to disappear.
- 2027-01-01 00:02–00:04 — hidden pane (`visibility="0"`) never activated the lab add-in; closed. `embed-lab-pane-visible.py` keeps `visibility="1"` so the lab ribbon button exists even after a lost race.
- 2027-01-01 00:09:37–00:18 — live window PID 41372 stayed open and responsive: the lab pane loaded with visibility=1, the right-dock close button closed it, and ribbon `Stylistic local check` reopened it. The second script bug was fixed here: in a lost race the dying page could briefly request `/taskpane.html` and mutate the document before dying (00:20:22 setup saw “Refused: document is not empty”). The server now serves a waiting shell at `/taskpane.html` while seed is armed; the launcher signals `/lab-seed-start` only after the race/button produces a stable page, `setup.js` seeds, posts `/lab-log?action=seed`, polls `/lab-next` and navigates to the real `/taskpane.html` in the same pane.
- 2027-01-01 00:24:06 — one-window run succeeded (Word PID 19580, launch 00:24:06.948, seed PASS 00:24:16.720 = +9.77 s, real taskpane GET +0.33 s, availability +0.24 s); Word was closed by the stop script and the lab registration removed.
- 2027-01-01 00:35–00:52 — scripts wrapped into `tools/e2e/word/` and `tools/e2e/word.ts` (replacing the earlier `word.ts`; the earlier `word.ps1`, `word-seed.ts` and `word-https.cs` are obsolete and still on disk untracked, outside this task's edit surfaces). Eight verification launches, all cleaned: 4 lost the race and the ribbon button rescued all 4; no two losses in a row failed. Three wrapper fixes during those launches: create the log files the proven script counts (`api.log` was missing on the first fresh run); `host.text()` uses live `body.getOoxml()` original-view parsing (Word's `getReviewedText("Original")` returned `palabraNN>` for pending deletions, and reading the saved docx immediately after `document.save()` returned the previous disk state); `Body.getOoxml()` adds a trailing empty paragraph for the empty body mark, stripped before comparing text. Final results: Word single `accept and reject` 1 passed (57.5 s total including builds); Word complete run 5 passed + 1 skipped (theme) in 1.6 min (results stats duration 93.8 s; 6 resets all `ACTION seed PASS`); Obsidian complete run 6 passed in 17.8 s. Every launch left no `WINWORD.EXE`, no listener on 3012/41733/9417 and only the two baseline WEF Developer values.
