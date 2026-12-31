# Word 2016 test VM

Creating the VM needs administrator rights on the Hyper-V host; starting, using and stopping it do not.
`oldword` and `oldword2` are throwaway Hyper-V Windows 10 VMs with Office 2016 (Word 16.0.9126.2116) and its
Trident/Internet Explorer 11 webview for checking this module in the oldest Word it supports. The guest desktop logs in
as `tester` and keeps the test files in `C:\setup`. The host keeps the Windows 10 evaluation ISO, the VM disk, the
Office Deployment Tool, the hub installer, logs and screenshots in a folder (`E:\vm` by default). None of those large
files belong in this repository.

The scripts are in `scripts/vm/`. They take the VM name (`-VmName`, default `oldword`) and the host folder (`-Root`,
default `E:\vm`) as parameters. They read `STYLISTIC_VM_PASSWORD` when it is set; otherwise they use the DPAPI credential
file made by `new-vm.ps1` in `<Root>\<VmName>.credential.xml` (this Windows user only). The password is never printed or
stored in the repository. `build-vm.ps1` fills the placeholder in `unattend.xml` into a temporary file outside the
repository before building the VM.

## What it needs

- Administrator rights only to create the VM (`new-vm.ps1` and `build-vm.ps1`; their `#Requires -RunAsAdministrator`
  line stops at once otherwise). Starting, using and stopping the VM, `guest.ps1`, `desk.ps1`, `install-office.ps1`
  and `update-e2e.ps1` do not need elevation.
- These files in the host folder (`-Root`):
  - `win10-eval.iso`: Windows 10 Enterprise Evaluation ISO from the Microsoft Evaluation Center.
  - `odt-setup.exe`: Office Deployment Tool from the Microsoft Download Center.
  - `StylisticHub-Setup-1.12.0.exe`: the Stylistic Hub 1.12.0 installer built from the Hub repository.
- `STYLISTIC_VM_PASSWORD` in the host environment, or the saved credential file (`<Root>\<VmName>.credential.xml`).
- An Office installation that still edits. Office is **not activated**: its trial lasts a few days; after it expires Word
  refuses to edit with «ha expirado la licencia» and the VM is created again.

## Create it

From an elevated PowerShell in the plugin folder, one command creates a fresh VM with the pinned Office 2016 build:

```powershell
.\scripts\vm\new-vm.ps1 -VmName oldword2
```

It takes `-VmName` (default `oldword`), `-Root` (default `E:\vm`) and `-WordBuild` (default `16.0.9126.2116`). With no
`STYLISTIC_VM_PASSWORD` it generates one and saves it in `<Root>\<VmName>.credential.xml`. It stops if a VM or disk with
that name exists and never deletes or overwrites one. Measured on `oldword3` in an elevated session: build 300 s,
boot 64 s, pinned Office install 317 s; the generated credential file works and Word 16.0.9126.2116 edits. It builds the
VM with `build-vm.ps1`, waits for boot and PowerShell Direct, and runs `install-office.ps1`, which copies
`office2016.xml` and runs the Office Deployment Tool `/configure` directly with `Version="16.0.9126.2116"
Channel="Current"`, `es-es`, ProPlusRetail with every app except Word excluded, and `<Updates Enabled="FALSE" />`. The old route (install current Office and then run
`OfficeC2RClient.exe /update user updatetoversion=...`) does not work and is not used. It disables the Office update
tasks, then checks that Word opens a synthetic document, closes the Spanish sign-in window, enters a sentence and reads
it back. It prints the Word build, whether Word edits and the day the Office trial ends.

## Test it

```powershell
bun run build
.\scripts\vm\update-e2e.ps1 -VmName oldword2
```

The second command runs the update check in Word 2016 on a synthetic document through the page's own build and the
production `apply`, `readMark`, `updateMark` and `resolveChange` functions. It copies the page and a patched synthetic
template into the VM, serves them over HTTPS on the guest's localhost, sideloads the lab manifest, starts Word on the
guest desktop, closes the Spanish sign-in window by clicking its X at (989, 78), and drives the named pauses:
`READY undo` (one Ctrl+Z) and `READY save` (save, close and reopen). It prints one PASS/FAIL line per case with texts,
writes the full log to `<Root>\update-e2e.log`, and ends by closing Word, removing the sideload and cleaning up.

Word 2016 (16.0.9126.2116) run on `oldword2` passed:

- mark a replacement with a comment; edit text to text, to deletion, to bold, to italic and back to text; restore the
  initial proposal; edit again and accept (comment kept);
- mark without a comment, edit and reject, with the exact original text back;
- two marks in one paragraph: changing one keeps the neighbour and its comment identical;
- another author's change in the same paragraph outside the mark survives update and accept, then rejects back;
- one Ctrl+Z returns the mark to the previous proposal;
- save, close, reopen, edit once more and accept.

## Known facts and faults of this Word

Details and evidence are in [odd/tasks/legacy-addin.md](../odd/tasks/legacy-addin.md) (log entries L2, L6–L12, L21, L28).

| Fault in Word 2016 (WordApi 1.1, Trident) | Consequence | How the module copes | Evidence |
| --- | --- | --- | --- |
| On start, unactivated Office 2016 opens the Spanish sign-in window «Iniciar sesión para configurar Office»; a fresh Windows 10 also shows the «Redes» discoverability flyout over it. | Word.run waits until the sign-in window is dismissed; the flyout catches a click meant for the window's X. | `build-vm.ps1` writes `HKLM\SYSTEM\CurrentControlSet\Control\Network\NewNetworkWindowOff` into the offline SYSTEM hive before first logon, so the flyout stays away; the check clicks the sign-in X at (989, 78) on the 1024×768 guest desktop. | oldword2 run, 2026-12-31; oldword3 creation, 2026-12-31 |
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
| Internet Explorer 11's cache answers a repeated GET unless the server forbids caching. | Polling repeats the first answer forever. | Each GET gets a unique query parameter. | L21; [legacy-addin.md](../odd/tasks/legacy-addin.md) |

Whoever learns something new updates this document in the same commit.
