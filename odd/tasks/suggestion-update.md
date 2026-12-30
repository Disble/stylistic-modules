# Change a pending suggestion: use an alternative, edit it, restore it

Delivery 2 of the editorial inquiry. Branches `feature/suggestion-update*` in stylistic-modules (from 51839bd) and `feature/suggestion-update` in stylistic-hub. This is the only specification; the Hub repository keeps a pointer. Mockups 10 and 11 are the visual reference and hold private text: never open `../stylistic-hub/design/`. Everything needed is below. Evidence from real Word: `../reject-word-testing/odd/tasks/word-update-recovery.md` and `BITACORA_REJECT_TRACKED_CHANGES.md`.

## Specs

S1. What the author does.
- «Usar esta alternativa» closes the inquiry and opens the card with that text in the field «Tu propuesta». Nothing is written yet. «Editar» opens the same field with the current proposal, on every pending card that has a mark. Comment-only cards and cards that could not be placed have neither.
- While the field is open the card hides «Aceptar», «Rechazar», feedback, «Editar» and «Consultar», and shows «Guardar propuesta» (primary) and «Cancelar». A blank text disables saving and shows «Escribe un texto para poder guardarlo.»
- «Guardar propuesta» changes the pending proposal and leaves the suggestion pending: never accepts, rejects or reports. Saving the text it already had only closes the field.
- When the proposal is not the initial one, the card shows «Propuesta inicial: …» and «Restaurar propuesta inicial», which goes through the same operation.
- Announcements: «Propuesta guardada. La sugerencia sigue pendiente.», «Propuesta inicial restaurada. La sugerencia sigue pendiente.», «Edición cancelada. Se conserva la propuesta anterior.»
- The suggestion keeps its id, its place in the review and its conversation. The inquiry shows the current proposal in its reference and in «Sugerencia inicial» the initial one.
- Under the alternatives: «Se abre en la tarjeta para que la revises. El documento no cambia hasta que aceptes.»

S2. One operation, `update(id, from, to)`, equal in the three hosts. Results: `updated`, `conflict`, `failed`.
- One at a time, in the same queue as accept and reject. Double clicks do nothing twice.
- Before writing, the host reads the mark. If the mark, its proposal or the original text under it is not what the card says: `conflict`, zero writes, and the card takes the text the document has when that text is a known proposal (`from`, `to` or the initial one). This also covers Ctrl+Z after an update. Accept and reject apply the same reading, so the author never accepts a text the card does not show.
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

## Shared names (base block; hosts import them, never redefine them)

`packages/core/src/suggestionUpdate/`
- `UpdateCheckpoint { from: string; to: string }`, `UpdateOutcome = { status: 'updated' } | { status: 'conflict'; text?: string } | { status: 'failed' }`, `ProposalOrigin = 'alternative' | 'author'`.
- `decideRecovery(checkpoint, found: { proposal?: string; original: 'intact' | 'changed' | 'unknown' }): 'finish' | 'undo' | 'put-back' | 'conflict'` (table of S3).
Review entry (shared ledger of `packages/ui`, the legacy ledger and the Obsidian card), all optional so stored reviews still load: `initialText`, `origin`, `update` (the checkpoint). `initialText` is written on the first change and removed when the initial one is restored.
Panel host: `ResultsPanelDeps.updateSuggestion?(target, text, origin): Promise<UpdateOutcome>`; without it there are no buttons.

## Tasks

- [ ] T1 | S6, shared names | worker | Base: core, entry fields, host interface, access retry | Risk: item 3
- [ ] T2 | S1, S2, S7 | worker | Shared card and Obsidian, end to end
- [ ] T3 | S1-S4 | worker | Word: skill for real Word, operation, recovery, real run | Risk: item 1
- [ ] T4 | S1-S4, S7 | worker | Word before 2024: operation, recovery, card | Risk: item 1
- [ ] T5 | S5 | worker, Hub | Final text and origin in feedback and follow-up | Risk: item 3
- [ ] T6 | S1-S7 | verifier | Real Word, Obsidian code paths, both directions of compatibility; then one correction round, one beta, the user's QA

Limits agreed with the user: one git worktree per writer; complete assignments, back only with the gate's quick checks and the coverage of their files passing; one verification, one correction round, one beta. Before passing eight assignments the parent stops and says why.
Left for later: «Detener respuesta» and the notices with «Reintentar» of mockup 11.

## Log

L1. «Dime, qué es lo que falta de la feature completa.» «los tokens no son infinitos, te necesito a ti para organizar» «los gates no se pueden tocas» «quiero confirmar que si tu ideas es crear worktrees para paralelizar el bloque grande que falta y las correcciones pendientes, mientras sigues orquestando, verdad?» «[continue]»
L2. Parent's choices, open to change: a missing mark on an intact original goes back to `from`, not to `to`; «Usar» only on cards with a mark; 5 seconds between attempts.
