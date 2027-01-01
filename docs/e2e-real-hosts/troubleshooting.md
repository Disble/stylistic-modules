# Troubleshooting

Start with the startup log.

## Start with the startup log

Every launch writes `dist/e2e/<run>/tests/<host>/startup.log`. It records each worker step (stand-in Hub, host launch, PID and CDP port), the host's console and page errors, and for Word the `ONE_WINDOW_OK` summary and stop script output. When a run never reaches a test, the last line of this file says how far it got.

Word also writes `dist/e2e/word/logs/`: `one-window.log` for the launch (baseline PIDs, race outcome, `OAlerts` activations, ribbon button), `access.log`, `api.log`, `lab.log`, `lab-seed.log`, `lab-reset.log`, `button-stop.log`, `build-pane.log` and `build-setup.log`. The full list is in [Reference](reference.md#output-files).

Find the exact message in a table below, apply the fix and rerun only the failed test with `--grep`.

## Any program

| You see | Why | What to do |
| --- | --- | --- |
| `STYLISTIC_E2E_OBSIDIAN: file not found: <path>` | The Obsidian executable is not at the default location and the variable is unset, or the variable points to a missing file. | Set `STYLISTIC_E2E_OBSIDIAN` to the absolute path of `Obsidian.exe` in `tools/e2e/.env`. |
| `STYLISTIC_E2E_PLUGIN_ROOT must be an absolute path to a stylistic-modules checkout; got "..."` | The variable is empty or relative. | Use an absolute path, for example `D:/path/to/checkout`. |
| `STYLISTIC_E2E_PLUGIN_ROOT: checkout not found: <path>` | The directory does not exist. | Fix the path in the variable or in `tools/e2e/.env`. |
| `STYLISTIC_E2E_PLUGIN_ROOT: plugin not found: <path>` | The checkout has no `plugins/<name>` folder. | Point the variable at the checkout root, not at a plugin folder. |
| `STYLISTIC_E2E_PLUGIN_ROOT: plugin package.json not found: <path>` | The checkout is incomplete. | Use a complete `stylistic-modules` checkout. |
| `STYLISTIC_E2E_PLUGIN_ROOT: dependencies not installed in <path>` | `node_modules` is missing in that plugin folder. | Install the dependencies in that checkout yourself. The library never installs into it or writes there. |
| `STYLISTIC_E2E_PLUGIN_ROOT: Word tsconfig.json not found: <path>` | The Word build reads the plugin's `tsconfig.json`. | Use a complete Word plugin folder in the checkout. |
| `Invalid run id` | `STYLISTIC_E2E_RUN` contains something other than digits. | Leave it unset or set only digits. |
| `Error: listen EADDRINUSE: address already in use 127.0.0.1:41733` or `...127.0.0.1:3012` | Another process holds the loopback port: 41733 for Obsidian, 3012 for Word. Often an earlier run still open or another local server. | Close the program you own that holds the port. Leave the installed Hub ports 41730–41732 alone. Rerun. |
| `Unsafe port` | The free port picked for Word's CDP was 3012 or between 41730 and 41733. | Rerun; a new port is picked. |
| A test fails after the program opened | The launch worked; the test assertion failed. | Read `failure.png`, `console.txt`, `trace.zip` and `results.json` in the run folder. The first failure stops the run, so rerun only that test with `--grep`. |

## Obsidian

| You see | Why | What to do |
| --- | --- | --- |
| `Hub redirect failed; refusing to start` | The library replaces the plugin bundle's installed Hub address `http://127.0.0.1:41732` with the stand-in origin and then checks the bundle. The address was not found, or a 41730–41732 address remains, so the run refuses to start. | Check that the selected plugin checkout still uses `http://127.0.0.1:41732` as the installed Hub address. If the plugin changed that address, the library's redirect must be updated. |
| `Isolated profile not active` | The isolated Obsidian did not give a usable CDP endpoint: it exited, has no PID, or its debugging port is 41730–41732. | Read `startup.log` for what Obsidian printed and retry. If it repeats, report it. Your own Obsidian is not the cause. |
| `CLI server error: Error: listen EADDRINUSE: address already in use \\.\pipe\obsidian-cli-User` in `startup.log` | Your own Obsidian is open and holds that pipe. The isolated run uses its own profile and is unaffected; this line appeared in the log of a passing run. | Nothing. Leave your Obsidian open. |

## Word

| You see | Why | What to do |
| --- | --- | --- |
| `baseline WINWORD pids present: <pids>; cold start requires none (leaving user Word alone)` | A `WINWORD.EXE` process is already running. The launch script requires a cold start and never closes your Word. | Save and close every Word window yourself, then rerun. |
| `STYLISTIC_E2E_TLS_CERT: file not found: <path>. Run bunx office-addin-dev-certs install in plugins/word to create a trusted localhost certificate, then retry.` | No certificate at the default location and `STYLISTIC_E2E_TLS_CERT` is unset or wrong. | Run `bunx office-addin-dev-certs install` once in `plugins/word`, or set the variable to the existing file. |
| `STYLISTIC_E2E_TLS_KEY: file not found: <path>. Run bunx office-addin-dev-certs install in plugins/word to create a trusted localhost certificate, then retry.` | No key at the default location and `STYLISTIC_E2E_TLS_KEY` is unset or wrong. | Same as the certificate: install or point the variable at the key file. |
| `STYLISTIC_E2E_TLS_CERT: <path> expired <date>. Run bunx office-addin-dev-certs install in plugins/word to create a trusted localhost certificate, then retry.` | The Office development certificate is past its expiry date. | Ask the person to renew the Office development certificate in `plugins/word`, then rerun. The library never renews it. |
| `lab manifest id already registered: <value>` | The lab manifest registry value under `HKCU\Software\Microsoft\Office\16.0\WEF\Developer` for `9e9b0fbe-a432-48ec-b9b0-bb413072c236` was left by an interrupted run. | Run the stop script described in [Clean up after an interrupted Word run](#clean-up-after-an-interrupted-word-run) and confirm it prints `lab manifest registered after cleanup: False`. Never touch the installed Stylistic add-in `5d0c6b1e-…`. |
| `Word pane build exited <n>; see <log path>` or `Word setup build exited <n>; see <log path>` | The webpack build of the pane or of the lab bundles failed before Word launched. | Read `build-pane.log` or `build-setup.log` in `dist/e2e/word/logs/`. Fix the reported build error, or install the dependencies of the checkout being tested, then rerun. |
| Word shows “This add-in is no longer available” | The document's web extension reference version differs from the manifest version. Both must be the same. | Keep `tools/e2e/word/manifest.xml` at the version the template's developer reference expects (`1.0.0.0`). Never change the installed Stylistic add-in. |
| `race lost and lab ribbon button did not open page`; Word may log `Add-in Error` with `0x8004308D` | Word activated the installed Stylistic add-in before the lab add-in. The launch script pressed the lab ribbon button `Stylistic local check` through UI Automation and no `/taskpane.html` request arrived within 20 s. A lost race does not mean a bad manifest. | Read `one-window.log` (`race outcome=`, activations, `Add-in Error UI element` lines) and `startup.png`. Rerun. Never unregister or change the installed add-in. |
| `Word did not settle within 30 s (last: ...)` or `lab ribbon button 'Stylistic local check' did not appear within 30 s` | The owned Word window did not show the lab ribbon button within the wait. | Read `one-window.log` for the settle polls, Home tab and activations. Clean up with the stop script, then retry. If it repeats, stop and report. |
| `owned Word pid=<n> exited before pane was ready`, `... exited while waiting to settle`, `... exited while waiting for lab ribbon button` or `... exited while monitoring race` | The owned Word process closed or crashed before the pane was ready. | Read `one-window.log` and `startup.png`. Retry once; if it exits again, report with both files. |
| `Word launch script exited <code>; see <one-window.log path> and <startup.log path>` | The launch script threw an error. | Open `one-window.log`; its last lines give the exact reason, usually one of the rows in this table. |
| `Word launch script did not report ONE_WINDOW_OK; see <one-window.log path>` | The script exited with code 0 without printing its success summary. | Read `one-window.log`; its last lines give the reason, usually one of the rows in this table. |
| `pane transition incomplete: seedPass=<bool> secondPaneRequest=<bool> availability=<bool> paneTarget=<bool> word=<title> cdpErr=<error>` | After Word launched, one of the readiness signals was missing before the deadline: seed `ACTION seed PASS`, the second `/taskpane.html` request, the `/api/v1/inquiries/availability` call, or the CDP page target titled `Stylistic`. | The `false` flag names what is missing. Read `lab-seed.log`, `lab.log`, `access.log` and `api.log` in `dist/e2e/word/logs/`. If `seedPass=False`, `lab-seed.log` holds the setup error. |
| `lab server is not healthy on https://localhost:3012` | The launch script's `curl.exe` to `/health` did not get `ok` within 3 s. | Check that port 3012 is free and the certificate is trusted, read `startup.log`, then rerun. |
| `lab server did not arm seed mode (HTTP <code>)` or `lab server did not accept seed start (HTTP <code>)` | The launch script asked the site to arm seeding or start seeding and got a code other than 204; the site answers 409 when the calls arrive in the wrong order. | Rerun. If it repeats, report with `access.log` and `lab.log`. |
| `embed-lab-pane-visible failed` or `template hash changed` | Patching the copied template with `embed-lab-pane-visible.py` (run with `uv run python -I`) failed, or the template's SHA-256 differed before and after copying. | Make sure `uv` works and that `.claude/skills/word-automation/assets/word-template.docx` is not being changed by another program, then rerun. |
| `Word reset timed out waiting for setup` or `Word reset failed: <setup output>` | Before a test, the reset page did not finish within 60 s, or its output lacked `ACTION seed PASS`. The setup page can throw `Refused: document is not empty ...`, `Could not clear the review ledger`, `applied <n>/<total>: ...`, `ledger entries <n>`, `restore <status> entries <n>`, `document not saved`, `Word did not save the synthetic document` or `setup must analyze the whole document`. | Read the message and `lab-reset.log` (or `lab-seed.log` during launch) in `dist/e2e/word/logs/`, fix the condition, then rerun. |
| `Saved document has no WordprocessingML body` | The saved docx read by `host.savedText()` had no WordprocessingML body. | Rerun. If it repeats, report it with the console and trace files. |
| `Word stop script exited <code>; see <button-stop.log path>`, `Word stop script did not confirm lab manifest removal` or `Word stop script left the owned Word process running` | Cleanup after the run did not finish cleanly: the stop script failed, the lab manifest value stayed, or the owned Word is still running. | Run the stop script yourself as described in [Clean up after an interrupted Word run](#clean-up-after-an-interrupted-word-run), read `button-stop.log`, and report if it still cannot clean up. |
| Skipped: `scrollbars follow live theme changes`, with reason `Word reads Office.context.officeTheme only at startup. The user’s Office settings are not changed.` | Word provides its theme only at startup, and the library never changes your Office settings. | Nothing. One skipped test in Word is expected; the run still passes. |

## Clean up after an interrupted Word run

If a Word run was interrupted before its cleanup ran, use the same script the library uses. From the repository root:

```powershell
powershell.exe -NoProfile -NonInteractive -File tools/e2e/word/stop-word-button.ps1
```

Run it after the run is over, not while a test run is active. It does this:

1. Reads the owned Word PID from `dist/e2e/word/logs/word.pid` and prints `owned Word pid=<n>`. If the file is missing, it skips the process step.
2. If that PID is running, tries to close only the scratch document `dist/e2e/word/run/category-filters-check.docx` through COM and verifies the document's `FullName` first. It closes that document without saving and quits Word only when no other documents remain; if other documents remain, it leaves Word alone. It waits up to 25 s for the process to exit.
3. If the process is still running, force-stops only that PID, and only when the scratch document can still be bound and Word has no documents left. Otherwise it refuses to force.
4. Writes the outcome to `dist/e2e/word/logs/button-stop.log`, including `STILL RUNNING` if the owned process survived.
5. Deletes `word.pid`.
6. Removes the lab manifest registry value for `9e9b0fbe-a432-48ec-b9b0-bb413072c236` under `HKCU\Software\Microsoft\Office\16.0\WEF\Developer`, unless started with `-KeepManifest`, and prints `lab manifest registered after cleanup: False`. It never touches the installed Stylistic add-in `5d0c6b1e-…`.
7. Removes `~$` lock files in `dist/e2e/word/run` (up to 12 rounds) and prints `WINWORD pids now: <pids>`.

The loopback server stops with the Playwright run itself.

## When to stop and report

- The same failure happens twice and you have no new idea. Do not rerun in a loop: every run opens a window on someone's screen.
- The launcher reports `race lost and lab ribbon button did not open page` and a retry repeats it. The script stops by design instead of trying variants.
- Cleanup reports `STILL RUNNING`, leaves a lab manifest registered, or leaves lock files. Report the log paths; do not kill other Word processes or edit the registry by hand.
- A startup message from this page repeats after its fix.

## Add a new cause

When you meet a failure that is not in these tables, add its exact message, the cause you confirmed in the code or logs, and the fix that worked to the matching table: Any program, Obsidian or Word. Do not guess a cause.
