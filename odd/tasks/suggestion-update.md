# Change a pending suggestion: use an alternative, edit it, restore it

Delivery 2 of the editorial inquiry. Branches `feature/suggestion-update*` in stylistic-modules (from 51839bd) and `feature/suggestion-update` in stylistic-hub. This is the only specification; the Hub repository keeps a pointer. Mockups 10 and 11 are the visual reference and hold private text: never open `../stylistic-hub/design/`. Everything needed is below. Evidence from real Word: `../reject-word-testing/odd/tasks/word-update-recovery.md` and `BITACORA_REJECT_TRACKED_CHANGES.md`.

## Specs

S1. What the author does.
- «Usar esta alternativa» closes the inquiry and opens the card with that text in the field «Tu propuesta». Nothing is written yet. «Editar» opens the same field with the current proposal, on every pending card that has a mark. Comment-only cards and cards that could not be placed have neither.
- While the field is open the card hides «Aceptar», «Rechazar», feedback, «Editar» and «Consultar», and shows «Guardar propuesta» (primary) and «Cancelar». A blank text disables saving and shows «Escribe un texto para poder guardarlo.»
- «Guardar propuesta» changes the pending proposal and leaves the suggestion pending: never accepts, rejects or reports. Saving the text it already had only closes the field.
- When the proposal is not the initial one, the card shows «Propuesta inicial: …» and a button visible as «Restaurar» with accessible name «Restaurar propuesta inicial», which goes through the same operation.
- Announcements: «Propuesta guardada. La sugerencia sigue pendiente.», «Propuesta inicial restaurada. La sugerencia sigue pendiente.», «Edición cancelada. Se conserva la propuesta anterior.»
- The suggestion keeps its id, its place in the review and its conversation. The inquiry shows the current proposal in its reference and in «Sugerencia inicial» the initial one.
- Under the alternatives: «Se abre en la tarjeta para que la revises. El documento no cambia hasta que aceptes.»

S2. One operation, `update(id, from, to)`, equal in the three hosts. Results: `updated`, `conflict`, `failed`.
- One at a time, in the same queue as accept and reject. Double clicks do nothing twice.
- Before writing, the host reads the mark. If the mark, its proposal or the original text under it is not what the card says: `conflict`, zero writes, and the card takes the text the document has when that text is a known proposal (`from`, `to` or the initial one). This also covers Ctrl+Z after an update.
- Accept and reject do not read the mark for untouched suggestions saved before this feature (no initial proposal and no checkpoint), preserving their old behavior with zero new reads. For a changed proposal or a checkpoint they read the mark; a missing mark, unknown proposal or mismatch with the changed proposal or checkpoint is refused before resolution and feedback with the conflict error. Only a known document proposal is adopted, and the card synchronizes so the author never accepts a text the card does not show. Compare what applying each proposal writes, never the raw anchor, preserving mismatched-anchor and partial Markdown behavior.
- Conflict text: «El texto cambió en el documento. No se modificó nada.» Failure text: «No se pudo cambiar la propuesta. La sugerencia sigue como estaba.» The field keeps what the author wrote.
- Neighbouring suggestions, other people's changes, comments, bold and italics are left exactly as they were. The comment of the suggestion stays.

S3. Recovery (Word and Word before 2024; the record lives inside the document, so an unsaved close loses mark and record together).
- Order: write the checkpoint `{ from, to }` in the entry, change the mark, then write the new text and remove the checkpoint. Never save the author's document.
- On opening, recovery runs before `reconcile`, which would take a missing mark as resolved outside. Decision, one pure function:

| Mark in the document | Original text at its place | Result |
| --- | --- | --- |
| proposes `to` | any | finish: the card shows `to` |
| proposes `from` | any | undo: the card shows `from` |
| missing | intact, place proven | put `from` back as pending |
| missing | changed or place unknown | conflict: no writes, say it once |
| proposes anything else | any | conflict: no writes, say it once |

- The checkpoint is removed after any of the five. Recovering twice changes nothing.
- A restored mark is a new mark: recognise it by id and text, never by the old object.
- Obsidian writes nothing in the note while a suggestion is pending: the update changes the stored review in one write and needs no checkpoint.

S4. Known behaviour of real Word that a simulated one does not show.
- `insertText(..., "Replace")` with tracking shows one Added change; the deleted side exposes none. Rejecting by paragraph also rejects the neighbours: act only inside the wrapper of that suggestion.
- Reject may remove the wrapper, the inner control and the comment. Keep the place with a control of the operation itself, removed at the end, also after a failure.
- Cleaning controls while tracking is on leaves revisions that block later marks: clean with tracking off and restore the author's setting.
- Word sometimes leaves empty Added revisions next to a wrapper: compare only revisions with text.
- Time and check with a real read after the write, never an empty `sync`.

S5. The Hub learns the text the author accepted. Today feedback sends only id, action and comment, so accepting «turquesa» would teach the profile that «celeste» was right.
- `GET /inquiries/availability` adds `proposalText: true`. Only then a client sends the new optional fields; a Hub that does not announce it receives today's bytes, and today's clients keep working.
- Feedback: optional `proposal: { text, origin }`, `origin` is `alternative` (came from the inquiry, also if edited later) or `author`; sent only when the final proposal is not the initial one, on accept and on reject. The Hub stores it with the decision and every reader that says what was accepted or rejected (profile update, feedback step, metrics text) uses it. The initial suggestion is never overwritten.
- Inquiry follow-up: optional `currentText`, sent when the proposal is not the one of the first question, so the investigator knows it. The stored first card does not change.

S6. «Consultar» after a restart. User, with every beta.3 installed: «oye, estoy con las betas y desaparecio la nueva feature por completo». The plugin asked once while the Hub was restarting and took the refused connection for a denial.
- No answer (no connection, 5xx, 408, 429) is not a denial. The panel asks again every 5 seconds until it is answered; the entries then appear by themselves. Any other 4xx, or `available` not true, is final until the next review or token.
- One chain at a time; a new check replaces it; no timer is left when the plugin unloads, the pane goes away or there is no review. No question is sent while access is unknown.

S7. Panel, equal in the three plugins (tokens, buttons and motion as in `editorial-fidelity.md`, Reference).

```css
.changed { display: grid; justify-items: start; gap: 2px; }          /* .small «Propuesta inicial: …» + subtle button with ArrowUndo */
.changed .btn { margin-left: -5px; padding: 5px; }
.field { display: grid; gap: 4px; }                                   /* label «Tu propuesta», textarea rows 2 */
.edit-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 4px; }
.more { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0 0 -4px -8px; } /* «Editar» (Edit icon), then «Consultar» */
.more .btn { padding: 5px 8px; }
```

«Usar esta alternativa» is a normal full-width button between the option's text and «Ver diferencias», described by the option's intent. On opening the field the focus goes to it with the text selected at the end; on saving, cancelling or restoring it returns to «Editar».

The visible restore button says «Restaurar» with accessible name «Restaurar propuesta inicial». The approved order of a normal card is category, original, proposal, initial proposal with «Restaurar», reason, actions (accept, reject, feedback), then the more row («Editar», «Consultar»). An editing card shows category, original, field and reason, hiding proposal, initial proposal, actions and more.

## Shared names (base block; hosts import them, never redefine them)

`packages/core/src/suggestionUpdate/`
- `UpdateCheckpoint { from: string; to: string }`, `UpdateOutcome = { status: 'updated' } | { status: 'conflict'; text?: string } | { status: 'failed' }`, `ProposalOrigin = 'alternative' | 'author'`.
- `decideRecovery(checkpoint, found: { proposal?: string; original: 'intact' | 'changed' | 'unknown' }): 'finish' | 'undo' | 'put-back' | 'conflict'` (table of S3).
Review entry (shared ledger of `packages/ui`, the legacy ledger and the Obsidian card), all optional so stored reviews still load: `initialText`, `origin`, `update` (the checkpoint). `initialText` is written on the first change and removed when the initial one is restored.
Panel host: `ResultsPanelDeps.updateSuggestion?(target, text, origin): Promise<UpdateOutcome>`; without it there are no buttons.

## Tasks

- [x] T1 | S6, shared names | worker | Base: core, entry fields, host interface, access retry | Risk: item 3 | e56f6c5
- [x] T2 | S1, S2, S7 | worker | Shared card and Obsidian, end to end | af63225
- [x] T3 | S1-S4 | worker | Word: skill for real Word, operation, recovery, real run | Risk: item 1 | f549533
- [x] T4 | S1-S4, S7 | worker | Word before 2024: operation, recovery, card | Risk: item 1 | 355ac4d/55d4f3f/2a14507
- [x] T5 | S5 | worker, Hub | Final text and origin in feedback and follow-up | Risk: item 3 | 3dc3a6f initial implementation; follow-ups pending
- [ ] T6 | S1-S7 | verifier | Real Word, Obsidian code paths, both directions of compatibility; then one correction round, one beta, the user's QA

Integration: `44d59d6` (2399 tests). Hub suite: 3519 tests.

Limits agreed with the user: one git worktree per writer; complete assignments, back only with the gate's quick checks and the coverage of their files passing; one verification, one correction round, one beta. Before passing eight assignments the parent stops and says why.
Left for later: «Detener respuesta» and the notices with «Reintentar» of mockup 11.

## Log

L1. «Dime, qué es lo que falta de la feature completa.» «los tokens no son infinitos, te necesito a ti para organizar» «los gates no se pueden tocas» «quiero confirmar que si tu ideas es crear worktrees para paralelizar el bloque grande que falta y las correcciones pendientes, mientras sigues orquestando, verdad?» «[continue]»
L2. Parent's choices, open to change: a missing mark on an intact original goes back to `from`, not to `to`; «Usar» only on cards with a mark; 5 seconds between attempts.
L3. User decision: «Tres plugins y compatibilidad del Hub (recomendado)» — one correction round, one beta, then the user's QA; T6 stays open.
L4. Verifier failures through real composition with fake ports: (1) after a ledger save rejection, editing celeste→turquesa wrote the mark and announced success while the stored ledger stayed celeste; a failed checkpoint must stop before the mark write preserving memory and stored state, and a failed final persistence must not announce success and must preserve S3 recovery. (2) after changing to turquesa, an external replace with esmeralda followed by accept delegated instead of refusing with zero resolution and feedback; missing marks and checkpoint mismatches must also refuse, while untouched beta.3 cards keep zero new reads and mismatched-anchor/partial Markdown behavior is preserved without comparing the raw anchor. (3) Ctrl+Z to celeste then accept twice updated the ledger but the visible card stayed turquesa and the second accept used unseen text; S3 recovery conflict reached only the console and a missing-mark conflict became resolved-outside. Shared UI synchronizes through the conflict error shape (`status: 'conflict'`, optional `text` only for a known proposal); Word persists interrupted conflict as non-actionable closed `proposal-conflict` with no document writes or feedback, one notice, and stable on reopen.
L5. Actual Word evidence (Word 16.0.20625 installed, not the Word 2016 VM; synthetic temp copies, own `/x` processes, lab manifest only during the run, port 3010, cleanup verified). Current Word plugin at `44d59d6`: five S3 start/recover rows, Ctrl+Z then one refusal before accept, external edit conflict, and two neighbours in one paragraph all passed; the pre-correction row 4 was resolved outside and row 5 was pending; both are corrected here. Legacy compiled ES5 in the same Word with tracking off: mark three suggestions (bold, comment, two in one paragraph), change, restore, change again, accept one and reject another, save, reopen and read, and missing mark with intact original put back all passed; neighbour text stayed untouched and paragraph XML matched ignoring `w:rsid*`. Saving rewrites `w:rsidR`/`w:rsidRDefault` on untouched paragraphs; paragraph `getOoxml()` returns the whole package.
Correction commits: shared UI `08747eb`, legacy `6fa195c`, Hub `3f76d8e`.
L6. User decision: «Sí, corregir solo estos casos». Obsidian `36a9fcf`; Word `d2b8ba1` requires a saved checkpoint and stops decisions on changed marks. Real Word proof at `d2b8ba1`: externally changing the original `azul`→`gris` while a changed card kept proposal `celeste` read as present, proposal `celeste`, originalText `gris`, original `intact`; the real adapter never emits explicit `changed` for a present wrapper. Before the fix, saving `turquesa` reported updated and guarded accept/reject resolved (`celeste` / `gris`); valid mismatched-anchor `The  old phrase` vs anchor `The old phrase` and partial Markdown `Otro *poco* de texto` stayed valid. The original guard now compares `originalText` with the anchor using placement's whitespace-insensitive equivalence, also refuses explicit `changed`, and stops before writes, resolution, feedback or adoption. T6 remains open.
