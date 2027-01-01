---
name: word-automation
description: "Trigger: drive Word, computer use, reproduce in real Word, click the task pane, screenshot Word, Office.js probe on a copy (Windows). Safely automate a copy."
license: Apache-2.0
metadata:
  author: disble
  version: "1.3"
---

Pane checks in real Obsidian or Word: use [e2e-real-hosts](../e2e-real-hosts/SKILL.md); this skill stays for what the library does not do (copies, timing, probes, Word 2016).

## Activation Contract

Use when a bug, latency or behavior question needs real Word on the user's Windows machine: clicking the add-in, timing host operations, taking screenshots, or running lab probes. Use it when no computer-use tools are available; PowerShell (COM + UI Automation + PrintWindow) does the work.

## Hard Rules

- Never open, save, focus or automate the user's original document or its Word process. Work on a copy in its own process (`WINWORD.EXE /x` or `/n <copy>`). A normal launch is absorbed by an existing Word, even one without a window.
- Never use `GetActiveObject('Word.Application')`; it returns whichever Word registered first, which may be the user's. Resolve your own instance through `AccessibleObjectFromWindow(OBJID_NATIVEOM)` on its `_WwG` child (`assets/WordCopyLab.ps1`), or bind by the exact copy path (`BindToMoniker`) and check `FullName`.
- Never stop Word with `Get-Process WINWORD | Stop-Process` (it kills the user's Word). Stop only the PID you started: close/`Quit(0)` on your own instance, wait, and force-stop only that same PID if it is still alive. Never run or copy a script that stops every Word with a window; one did and killed the user's Word.
- A Word left behind keeps the WebView2 user-data folder busy, so the next session's add-in pane cannot start. End every run by proving none of your Word processes remains, and delete `~$` lock files after the process ends, with retries.
- Hash the original before and after copying, and again after the experiment. Report both hashes.
- Act on the copy only through `Get-CopyDoc` (it checks `FullName`) and `Invoke-InCopy` (geometry guard). No SendKeys.
- Click "Analizar y sugerir" only through `Invoke-GuardedAnalysis` (1..5000-character selection). Analyzing the whole manuscript burns the model quota.
- Time host operations with a real read after them, never an empty `sync`.
- PowerShell does not hoist functions: define every helper before the code that calls it, and dot-source the asset before use.
- A sideloaded add-in loads only in the session of a visible document that references it. `MsoWorkPane` does not prove the pane loaded: look for its own UI or its own requests to the dev server.
- Never touch the installed Hub (ports 41730–41732). Serve lab probes on another port, register the lab manifest only during the run, and remove that registration afterwards.
- Delete copies, screenshots, lab logs and scratch scripts when done.

## Decision Gates

| Need | Route |
|---|---|
| Use the production add-in on a copy | `Start-CopyWord` → `Invoke-InCopy 'Stylistic'` → buttons by accessible name |
| Test a local build of this repo | Follow `docs/word-automation-windows.md`; `plugins/word` fixed port is 3000, lab probes must pick another |
| Run Office.js probes | Lab manifest sideload + `assets/word-update-probe.ts` + `assets/run-word-update-probe.ps1` + `assets/webpack.probe.config.js` |

## Execution Steps

1. Read `docs/word-automation-windows.md`.
2. Copy the original into scratch with the hash check. Find the original's Word PID by window title (`Get-Process WINWORD`) if it is open.
3. Set `$Copy` and `$OrigPid`, then dot-source `assets/WordCopyLab.ps1`.
4. Run `Start-CopyWord`. Dismiss "WebView Stop On Load" with `Close-WebViewStopOnLoad`.
5. Act and observe: `Invoke-InCopy`, `Save-CopyScreenshot`, `Set-CopyView`, `Select-CopyRange`.
6. Run `Stop-CopyWord`, prove no Word of yours remains, re-check the original's hash, and delete the scratch files (including `~$` files).

## Output Contract

Report what ran on which copy, observed results with numbers or screenshots, the original's hash before and after, and confirmation that no Word, manifest registration or listener of yours remained; list deleted scratch.

## References

- `docs/word-automation-windows.md`: safety model, how to run, known faults table.
- `assets/WordCopyLab.ps1`: PowerShell helpers.
- `assets/word-update-probe.ts`: Office.js probe that uses this repo's adapters.
- `assets/run-word-update-probe.ps1`: safe sideload run of that probe.
- `assets/webpack.probe.config.js`, `assets/word-update-probe.html`, `assets/manifest.lab.xml`: local lab bundle and manifest.
- `assets/embed-lab-pane.py`: makes a copy open the lab task pane.

Whoever learns something new about real Word updates the faults table in `docs/word-automation-windows.md` in the same commit.
