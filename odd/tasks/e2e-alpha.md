# Real-host E2E alpha · Obsidian

Prove and fix the white scrollbar in the dark pane without repeating a whole manual run.

## Specs

- S1. Private `tools/e2e` workspace. Use Playwright Test directly, including its Frame, fixtures, waits, traces and reports.
- S2. Own only the host, stand-in Hub, synthetic suggestions and cleanup, including on failure or interruption.
- S3. Keep program details behind the host fixture. Write tests against the shared pane.
- S4. One window per run. Reset before each test. Support `--grep` and consecutive runs.
- S5. Six tests: filter counts and empty results; selected row and keyboard; scroll containment; filtered accept/reject; inquiry differences; themed scrollbars. Only row and containment need 280 and 480 px.
- S6. Observe dark scrollbar failure in Obsidian before the fix. Follow live theme changes, cover both themes, add a unit test and retain before/after screenshots.
- S7. Isolated profile and synthetic vault under ignored `dist/e2e/`. Verify ownership before acting. No user windows, installed Hub, external network, analysis or model.
- S8. Opt-in real runs only. Workspace `verify` only type checks.
- S9. Capture actual and expected values, screenshot and console on failure, and one set of measurements per run.

## Tasks

- T1. Obsidian alpha and scrollbar regression (S1–S9).
- T2. Word host later, using the same tests.

## Log

- «Crees que podamos crear un miniframework sobre playwright con todo lo que están aprendiendo sobre automatizar pruebas end to end?»
- «estaba pensando desarrollar rápidamente una alfa de la lib e2e que hablamos [...] creo que tendría que ser un package nuevo»
- «parece desde mi punto de vista que está repitiendo las mismas pruebas una y otra vez»
- «podríamos validar este cambio menor con la nueva lib e2e»
