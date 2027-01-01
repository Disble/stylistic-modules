# Driving Word on Windows for debugging

How agents reproduce add-in behavior in real Word on the user's Windows machine
without touching the user's documents. Helpers live in
`.claude/skills/word-automation/assets/`.

## Safety model

- The user's manuscript is never opened, saved, focused or automated. Work on a
  copy: hash the original (`sha256sum`) before and after `cp`, and compare the
  hashes after every experiment.
- The copy runs in its own Word process (`WINWORD.EXE /x "<copy>"` or
  `/n "<copy>"`). A normal launch is absorbed by an existing Word, even one
  without a window. The user's Word process may hold unsaved work: never send it
  keys, never change its focus, never use `GetActiveObject('Word.Application')`
  (it can return the user's instance), never close it.
- Resolve one Word instance through `AccessibleObjectFromWindow` with
  `OBJID_NATIVEOM` on its `_WwG` child (`Get-WordAppForWindow` in the asset), or
  bind to the copy through `[Runtime.InteropServices.Marshal]::BindToMoniker(<copy path>)`
  and check `FullName` before every COM action (`Get-CopyDoc` does both).
- Stop a process only by the PID you started, after `$app.Quit(0)` on your own
  instance; force-stop only that same PID if it still exists. Never
  `Get-Process WINWORD | Stop-Process`: an earlier probe did that and killed the
  user's Word. Never run or copy that pattern.
- A Word left behind keeps the WebView2 profile busy, so the next session's
  add-in pane cannot start. Every run ends by proving none of your Word
  processes remains (`Get-Process WINWORD` minus the baseline) and by removing
  `~$` lock files after the process ends, with retries.
- UI clicks go through UI Automation with a geometry guard. The element's
  center must lie inside the copy's window and outside the original's, and
  the copy must not be minimized (`Invoke-InCopy`).
- Analysis guard: clicking "Analizar y sugerir" with no selection sends the
  whole document (over 1,000,000 characters) and spends the model quota. Click
  it only through `Invoke-GuardedAnalysis`, which requires a 1..5000-character
  selection in the copy.
- The installed Hub (ports 41730–41732) is never touched. Lab probes serve on
  another port, register the lab manifest only during the run, and remove it
  afterwards.
- Delete copies, screenshots and scripts from scratch when done. Also remove
  our own Word `DocumentRecovery` subkeys when a force-stopped probe leaves a
  recovery prompt for a synthetic file; never touch another document's entries.

## How to run the update probe

```bash
powershell.exe -NoProfile -ExecutionPolicy Bypass -File \
  .claude/skills/word-automation/assets/run-word-update-probe.ps1
```

It copies `assets/word-template.docx` into a temp folder,
embeds the lab pane reference (`embed-lab-pane.py`), registers
`assets/manifest.lab.xml` in HKCU only for the run, starts a local HTTPS webpack
dev server on port 3010, and drives the phases `prepare`, `update-restore`,
`verify` and `acceptance` in the installed Word. It closes and reopens the same
copy between saved phases, prints the logs and document XML comparison, stops
only its own Word PID, and removes its server, manifest and temp folder.
`-Keep` keeps the temp evidence folder.

## Recipes

| Goal | How |
|---|---|
| Start the copy | `Start-CopyWord`, then `Close-WebViewStopOnLoad <pid>` if a dev add-in loads |
| Click a ribbon or task-pane button | `Invoke-InCopy '<accessible name>'`; take the first element that has an InvokePattern (the ribbon Group "Stylistic" comes before the Button) |
| See the screen | `Save-CopyScreenshot <png>` (`PrintWindow` flag 2, works without focus) |
| Change view | `Set-CopyView 3` (Print Layout) / `1` (Draft) |
| Select text | `Select-CopyRange <fraction> <chars>` |
| Close | `Stop-CopyWord` (`Quit(0)` on the owned PID) |
| Run Office.js probes | `run-word-update-probe.ps1`; the general lab pattern uses `embed-lab-pane.py` + a local HTTPS webpack dev server with `LAB_DIR` and `autorun.json` |

## Known faults of real Word

| Fault | Where measured |
|---|---|
| `uniqueLocalId` changes every session; `Paragraph.text`/`search` show both sides of pending changes; `getTrackedChanges` on a range misses insertions after an earlier change. | [`suggestion-addressing.md`](../plugins/word/odd/tasks/suggestion-addressing.md) M8 |
| A wrapper loses a trailing space; a content control across a paragraph break throws `GeneralException`; footnotes are outside body and tables, so suggestions there cannot be placed. | [`suggestion-addressing.md`](../plugins/word/odd/tasks/suggestion-addressing.md) M8–M9 |
| Proxies are invalid after a reject and must be loaded again; `ContentControl.tag` can be missing on an unloaded proxy. | [`troubleshooting.md`](../plugins/word/docs/troubleshooting.md) and [`replace-resolution-postmortem.md`](../plugins/word/docs/replace-resolution-postmortem.md) |
| Comments cost about 2.5 s each and Word deletes its own comment when the marked text disappears. | [`comment-layout-latency.md`](../plugins/word/odd/tasks/comment-layout-latency.md) L4–L19 |
| `getReviewedText("Current")` of the wrapper includes control delimiters and both sides; the inner inserted-side control `.text` is the proposal and `Original` is clean. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| A present mark always reports `original: "intact"`; an external edit of the deleted original (`azul`→`gris`) leaves proposal `celeste` but reads `originalText: "gris"`. Explicit `changed` is never emitted for a present wrapper. Compare `originalText` with the anchor ignoring whitespace, as placement does, never the raw anchor. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Reject inside a wrapper removes wrapper, inner control and comment; a control around the wrapper survives; empty Added revisions remain and must be ignored when comparing text. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Native Word undo after a proposal change took three undo steps to alter the mark; the host reading caught the mismatch before accept. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Saving a document rewrites `w:rsidR`/`w:rsidRDefault` in untouched paragraphs while `w14:paraId`/`w14:textId` stay; `getOoxml()` on a paragraph returns the whole package, so compare its sliced paragraph XML ignoring `w:rsid*`. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| `getOoxml()` of a control includes the control itself. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| `insertOoxml(..., "Replace")` on a wrapper with comment markers throws `GeneralException` unless the package includes `/word/comments.xml` with the matching comment id. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Editing the insertion directly with tracking on works for text to text only; with tracking off it untracks the edit and changes the original side, and another author adds stray `Added ''`/`Deleted` revisions. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| A rejected wrapper loses other people's insertions inside it; changes outside the wrapper survive. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Changing a proposal in one host write replaces the wrapper content with one hidden inner `w:sdt` (`alias`, `tag`, `id`, `placeholder`), one comment marker set plus `/word/comments.xml`, and restores the tracking mode in the same batch. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| A pending proposal wrapper carrying Word-injected `w:customXmlInsRangeStart`/`w:customXmlInsRangeEnd` markers (saved and reopened) had failed before any write in the legacy paragraph parser with `UnsupportedContent: Unsupported element in paragraph: w:customXmlInsRangeEnd`. Modern update preserves the wrapper's boundary markers, XML and IDs and copies the wrapper's `/word/comments.xml` part instead of rebuilding it from Office.js `Comment.id`. Real Word 16.0.20625 synthetic probe passed edit, restore, delete, bold/italic, comments, tracking on/off, one undo, reopen and accept/reject with those markers; interior markers still refuse. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Real Word still needs verification for tracking-mode restoration after a failed `insertOoxml` sync and for a package comments part when unrelated document comments exist. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| After force-stopping Word, a same-named file triggers "the last time you opened ... caused a serious error"; use unique scratch names and close with `Close(0)` + `Quit(0)`. | [`suggestion-update-word.md`](../plugins/word/odd/tasks/suggestion-update-word.md) |
| Word 2016 compatibility is checked on the separate virtual machine documented in [`word-2016-vm.md`](../plugins/word-legacy/docs/word-2016-vm.md). | [`word-2016-vm.md`](../plugins/word-legacy/docs/word-2016-vm.md) |
| Word 16.0.20625: `Get-Process WINWORD`.MainWindowHandle can be an `MSO_BORDEREFFECT_WINDOW_CLASS` helper with an empty title instead of the visible `OpusApp` document frame. Find the visible `OpusApp` by PID with `EnumWindows` before screenshots or UI Automation. | [`category-filters.md`](../odd/tasks/category-filters.md) real-Word check (2027-01-01) |
| A lab task pane can be inspected over CDP when its Word process starts with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port> --remote-allow-origins=*` in the environment; the port exposes only that Word's WebView2 targets. Select the lab URL when another add-in is also listed. | [`category-filters.md`](../odd/tasks/category-filters.md) real-Word check (2027-01-01) |
| Word 16.0.20625 task-pane content stayed 320 px (350 px dock) at default, with `word/webextensions/taskpanes.xml` `width` set to 310 or 600, and at Word's minimum outer window width (320 px). Synthetic `PostMessage` drags on the pane border did not resize it; narrower layouts need the WebView2 viewport resized when global mouse input is forbidden. | [`category-filters.md`](../odd/tasks/category-filters.md) real-Word check (2027-01-01) |
| Two sideloaded add-ins racing at Word startup: if the installed Stylistic add-in (`Id=5d0c6b1e-...`) activates before the lab add-in (`Id=9e9b0fbe-...`), the lab pane never stays; OAlerts logs `Add-in Error ... P3: 0x8004308D` only sometimes. Lab first opens the pane. With the document taskpane `visibility="0"` Word never activates the lab add-in at all (no ribbon button); with `visibility="1"` the lab ribbon button exists even in a lost race and invoking it via UI Automation opens the pane (status may still read `Loading Add-ins`; do not wait for that text to clear). | `dist/real-host/word/PROCESS.md` / real-Word checks (2027-01-01) |

## Lessons

- PowerShell does not hoist functions: dot-source the asset and define any
  helper before the line that calls it.
- A sideloaded add-in loads only in the session of a visible document that
  references it. `MsoWorkPane` does not prove the pane loaded: look for its own
  requests to the dev server.
- Task-pane elements (WebView2) are not under the Word window handle. Search
  from `AutomationElement.RootElement` and filter by geometry.
- An empty `context.sync()` with nothing queued never reaches Word and always
  returns 0 ms. To time a host operation, follow it with a real read such as
  `document.load("changeTrackingMode")`.
- In Print Layout on a large document, a comment insert or delete makes the
  next host read wait about 2.5 s, while Word lays out comments. Text edits,
  content-control edits and custom XML part writes cost 2–110 ms. About 3 s of
  idle absorbs the comment-layout wait. Draft view removes it.
- Synthetic lab fixtures can hide host costs. Lab runs once seeded suggestions
  at the end of the body and created no comments, so they missed the
  comment-layout wait. Reproduce with the production flow on a copy of the
  real document.
- A leftover Word process blocks the next session's add-in pane; always prove
  none of the Word PIDs you started survives before starting another session.
