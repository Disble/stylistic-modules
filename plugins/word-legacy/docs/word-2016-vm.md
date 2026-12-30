# Word 2016 test VM

`oldword` is a throwaway Hyper-V Windows 10 VM with Office 2016 (Word 16.0.9126) and its Trident/Internet Explorer 11 webview
for checking this module in the oldest Word it supports. The guest desktop logs in as `tester` and keeps the test files in
`C:\setup`. The host keeps the Windows 10 evaluation ISO, the VM disk, the Office Deployment Tool, the hub installer, logs
and screenshots in a folder (`E:\vm` by default). None of those large files belong in this repository.

The scripts are in `scripts/vm/`. They take the VM name (`-VmName`, default `oldword`) and the host folder (`-Root`,
default `E:\vm`) as parameters. They read the guest password from the `STYLISTIC_VM_PASSWORD` environment variable and stop
with a clear error when it is missing; never write the password in a file. `build-vm.ps1` fills the placeholder in
`unattend.xml` into a temporary file outside the repository before building the VM.

## What it needs

- An elevated PowerShell session on the Hyper-V host (Hyper-V administration and PowerShell Direct).
- `win10-eval.iso`, `odt-setup.exe` and `StylisticHub-Setup-1.12.0.exe` in the host folder (`-Root`).
- `STYLISTIC_VM_PASSWORD` set in the host environment for every script.
- An Office installation that still edits (the evaluation Word is unactivated; dismiss its modal and keep Word in the
  foreground when clicking or reading through COM).

## Build and prepare

```powershell
$env:STYLISTIC_VM_PASSWORD = '<the tester password>'
.\scripts\vm\build-vm.ps1                 # defaults: -VmName oldword -Root E:\vm
.\scripts\vm\install-office.ps1           # default config: scripts\vm\office2016.xml
```

`build-vm.ps1` creates the VM from the ISO, injects `unattend.xml`, enables the guest service interface and starts it.
`install-office.ps1` copies the Office Deployment Tool, `office2016.xml` and the hub installer into `C:\setup`, runs the
deployment, and prints the installed Word version and Click-to-Run channel.

## Run a command or a desktop script

```powershell
# PowerShell Direct, inside the VM as tester (no interactive desktop):
.\scripts\vm\guest.ps1 -Command "Get-Process WINWORD -ErrorAction SilentlyContinue | Select-Object Id,MainWindowTitle"

# A PowerShell script on the interactive desktop, printing what it wrote:
.\scripts\vm\desk.ps1 -Script @'
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.MessageBox]::Show('ready')
'@

# A screenshot after the script (saved to <Root>\shots\<Shot>.png by default E:\vm\shots\shot.png):
.\scripts\vm\desk.ps1 -Script "Start-Process notepad" -Shot ready
```

`desk.ps1` writes the script, runs it through a scheduled task in the tester session and returns its output after it ends
or after `-TimeoutSeconds` (120 by default). To click inside Word, prepend the contents of `scripts/vm/lib.txt` (the
`M.Click(x, y)` P/Invoke helper) to the desktop script. Use `-VmName` and `-Root` when using another VM or folder.

## Run the in-Word e2e check

`bun run build` (not `build:module`) writes `dist/e2e/e2e.js` and `dist/e2e/taskpane.html` beside the pane build. Serve
`dist/` over HTTPS with a server that answers `POST log` (the check posts every step there), sideload
`dist/e2e/taskpane.html` in Word 2016 as a task pane page, and read the result both in the pane and in the server log. The
check seeds its document, exercises marking, resolving, comments and Word's XML, and ends with `DONE` and `read resolved`.
The pane build itself can be checked by loading the hub's task pane or the sideloaded page and running an analysis.

## Known faults of this Word

Details and evidence are in [odd/tasks/legacy-addin.md](../odd/tasks/legacy-addin.md) (log entries L2, L6–L12, L21).

| Fault in Word 2016 (WordApi 1.1, Trident) | Consequence | How the module copes | Evidence |
| --- | --- | --- | --- |
| `paragraph.search` trims a trailing space from the hit. | A target ending in a space loses it when marked or found by search. | Read marks and original text from OOXML; never infer a conflict from search. | L6, L7; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| `paragraph.text` carries U+0005 where a comment is referenced and leaves out deleted text. | Displayed text cannot tell a comment reference or a deletion from edits. | Read text and marks from `getOoxml` with the library. | L6; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| The body package ends with one empty paragraph the document does not have. | Paragraph counts differ by one on a real document. | `readDocument` drops the extra final empty paragraph. | L11; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| `range.insertContentControl()` on a range ending in a space leaves the space outside the control. | A rejected deletion returns one space too many. | Write the `w:sdt` inside the OOXML package instead. | L9(a); [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Word renumbers comment and revision ids when it receives a package. | Fixed ids in a package are not stable in the document. | Find marks by control tag, comments by their content shape. | L6; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| WordApi 1.4 is unavailable: `getTrackedChanges`, `TrackedChange.accept/reject`, `Comment.delete`, `changeTrackingMode` and custom XML parts are missing. | Tracked changes cannot be found by tag; comments cannot be listed or deleted; tracking cannot be turned off; review memory cannot use custom XML. | Accept/reject only via tagged OOXML controls with tracking off; review ledger in document settings; no comment cleanup; tracked cards cannot be changed or resolved from the pane. | L2, L9(c), L10, L22–L23; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Track Changes mode is not exposed by WordApi 1.1 and `/word/settings.xml` lacks the flag in this build. | Checking the setting directly gives the wrong answer. | Probe with a zero-width space and `getOoxml`, then remove it. | L10; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| With Track Changes on, Word tracks a package we insert as the user's own edit; hidden content controls also add empty revisions. | OOXML marking gives the wrong revisions and extra changes. | Edit plainly through Word (`insertText`, `font`) and put point comments; write no controls in that mode. | L10; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Word sometimes leaves empty Added revisions next to a wrapper, and rejecting by paragraph reaches neighbours. | Counting all revisions or rejecting the paragraph changes nearby suggestions. | Count only revisions with text; resolve inside the suggestion's control, never the whole paragraph. | S4 of `odd/tasks/suggestion-update.md`; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Cleaning controls while tracking is on leaves revisions that block later marks. | Later marks fail or nest revisions until the mode is off. | Clean controls with tracking off and restore the author's setting. | S4 of `odd/tasks/suggestion-update.md`; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Internet Explorer 11's cache answers a repeated GET unless the server forbids caching. | Polling a running analysis repeats the first answer forever. | Each GET gets a unique query parameter. | L21; [legacy-addin.md](../odd/tasks/legacy-addin.md) |
| Unactivated Office shows a modal that blocks `Word.run` until dismissed, and only receives clicks when Word is foreground. | Desktop checks appear to hang. | Dismiss the modal and bring Word to the foreground before the script. | L7; [legacy-addin.md](../odd/tasks/legacy-addin.md) |

Whoever learns something new updates this document in the same commit.
