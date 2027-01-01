# Proposal update in real Word (T3 evidence)

Word 16.0.20625 on the lab machine, synthetic documents only in temp folders,
one `/x` Word process per session, lab manifest registered only during the run,
local dev server on port 3010. Command:
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .claude/skills/word-automation/assets/run-word-update-probe.ps1`.

| Case | Result |
| --- | --- |
| Seed three suggestions, two in one paragraph, bold anchor, comment, foreign revision | passed |
| Change s1, change twice, restore initial | updated; ledger initial/origin correct; mark and comment stayed |
| Both in one paragraph (s1 and s2) | each changed and restored without touching the other; bold stayed |
| Save, close, reopen | all wrappers/inner controls, comment, bold revision and foreign revision persisted; ledger restored s1 |
| Ctrl+Z after a change then accept | native Word undo steps changed mark after 3 undos (`proposal=""`); guard refused accept with conflict text; inner accept not called |
| External edit under the mark | update conflicted with zero writes; edited mark remained |
| Trailing space anchor | apply failed cleanly: "Word no envolvió el texto completo de la sugerencia" |
| Paragraph-break anchor | apply failed cleanly: `unsupported-paragraph-edit` |
| Footnote text anchor | apply failed cleanly: `not-found` (footnote not in body snapshot) |
| S3 row 1: checkpoint written, mark still `from` | restore undid checkpoint; card kept `from` |
| S3 row 2: checkpoint, wrapper rejected, operation control intact | restore put `from` back as a new pending mark; operation control removed |
| S3 row 3: checkpoint, mark applied as `to` | restore finished; card shows `to`, initial kept |
| S3 row 4: checkpoint, mark missing, no place proof | conflict, no writes, checkpoint removed |
| S3 row 5: checkpoint, mark proposes other text | conflict, no writes, checkpoint removed |

Document XML after save/close/reopen: `updated-restored-vs-reopened` identical
(10769 chars); baseline differs from restored because the restored proposal has
its own revision/control ids and text ids. Run ended with no new `WINWORD` PID,
no lab manifest key, and no dev server left; temp run folder removed unless
`-Keep` is passed.

Observed faults added to the skill table: wrapper `getReviewedText("Current")`
includes `<<...>` delimiters and both sides, while the inner inserted-side
control `.text` is clean; rejecting removes wrapper, inner control and comment,
while an outer operation control survives; native Word undo needed three steps
to alter the mark; a force-stopped Word leaves a same-name recovery prompt
(DocumentRecovery), so the harness uses unique scratch names and closes with
`Close(0)` + `Quit(0)`.

## Second real run (accept/reject regression)

Same Word 16.0.20625 and safety rules; the probe now runs `prepare`,
`update-restore`, `verify` and `acceptance`.

| Case | Result |
| --- | --- |
| Suggestion whose document text differs from anchor (`The  old phrase`, double space) | change, restore, change again, accept: PASS; same for reject: PASS |
| Suggestion with partial Markdown (`Un *poco* de texto`) | change, restore, change again, accept: PASS; same for reject: PASS |
| Plain suggestion accept and reject | PASS, with zero `readSuggestionMark` calls |
| Main seed/update/restore and reopen | PASS; XML after save/reopen identical |

The old rows/Ctrl+Z/external-edit/edge phases were removed from the script after
their results above; the template now lives in `assets/word-template.docx`.


## Third real run (correction round)

Word 16.0.20625 (the installed current Word, not the Word 2016 VM), synthetic
copies only, own `/x` process per phase, lab manifest only during the run, port
3010, no new probe framework and temp files removed afterwards.

| Case | Result |
| --- | --- |
| Current plugin interrupted recovery: saved document with missing mark and unknown place `corr000000000001`, reopened through `restore` | `recoveryConflicts` once, entry closed `proposal-conflict`, checkpoint cleared, mark read once, no document content writes, second reopen no read/write and same closed review |
| Guard on live external edit: change to second proposal, external replace with esmeralda, accept; then replace with known first proposal and accept | unknown mismatch refused `status: "conflict"` with S2 message and no `text`, no resolution/feedback, ledger unchanged; known proposal refused with `text: "first proposal"` and ledger adopted it |
| External edit under the mark | conflict, zero writes, no stray operation control |
| Two neighbours in one paragraph | one changed, the other stayed intact and accepted afterwards |
| Legacy compiled ES5 in the same Word, tracking off | marked bold, comment and two suggestions in one paragraph; change, restore, change again, accept one, reject another, save, reopen and read; missing mark with intact original put back; texts and neighbour paragraph XML matched ignoring `w:rsid*` |

Finding recorded in `docs/word-automation-windows.md`: saving changes
`w:rsidR`/`w:rsidRDefault` on untouched paragraphs (`w14:paraId`/`w14:textId`
stay the same); paragraph `getOoxml()` returns the whole package, so compare the
sliced paragraph XML ignoring `w:rsid*`.
