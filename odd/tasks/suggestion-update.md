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

S2. Changing a proposal. One operation, `update(id, from, to)`, equal in the three hosts; results `updated` and `failed`. One at a time, in the same queue as accept and reject; double clicks do nothing twice.
- In both Words the content of the mark is replaced in one host write; the mark is never absent. Obsidian changes only its record.
- If it fails, the panel says «No se pudo cambiar la propuesta. La sugerencia sigue como estaba.» and success is never announced. The field keeps what the author wrote.
- Accept takes whatever the document shows; reject gives the original back. The plugin does not compare the card with the mark and never refuses because they differ.
- Neighbouring suggestions, other people's changes outside the mark, comments, bold and italics are left exactly as they were. The comment of the suggestion stays.

S3. No recovery. There is no checkpoint, operation control, put-back, recovery on reopening, `proposal-conflict` status, conflict check before accept or reject, or conflict notice. Reopening is beta.3's.

S4. Known facts of real Word (Word 16.0.20625).
- `insertText(..., "Replace")` with tracking shows one Added change; the deleted side exposes none. Rejecting by paragraph also rejects the neighbours: act only inside the wrapper of that suggestion.
- Reject may remove the wrapper, the inner control and the comment. A rejected wrapper loses another author's insertions inside it; changes outside survive.
- `getOoxml()` of a control includes the control. `insertOoxml(..., "Replace")` without the comments part throws `GeneralException`; keep the comment markers once and include `/word/comments.xml`.
- Editing the insertion directly with tracking on works for text to text only; with tracking off it untracks the edit and changes the original side, and another author adds stray `Added ''`/`Deleted` revisions.
- The working form for a proposal change unwraps the wrapper's `sdtContent`, builds one inner `w:sdt` (`alias` anchor, `tag stylistic:track-change:<id>`) around the new insertion, deletion or formatting change with unique `w:id`s, and replaces it in one batch with tracking off and restored, followed by one sync.
- Measured with Word 16.0.20625: the six transitions accept and reject with the expected texts, neighbours, outside changes and comments survive, one undo restores the previous state, save/reopen and a second change work, and tracking on or off before the call gives the same result and restores the mode.
- In Word 2016 the same call was measured on 2026-12-16 for marking, accepting and rejecting; changing a proposal there is still to be proved.
- Cleaning controls while tracking is on leaves revisions that block later marks: clean with tracking off and restore the author's setting. Word sometimes leaves empty Added revisions next to a wrapper: compare only revisions with text. Time and check with a real read after the write, never an empty `sync`.

S5. One rule: what the card holds at that moment is what counts.
- On accept and on reject, that text is what the profile learns, through the usual workflow, which does not change. The Hub code at ca6353c already does this: keep it.
- On asking the investigator, first question or follow-up, it receives what the card holds then. Check it with the real panel and Hub.
- The state (consulted; final wording initial, alternative or edited; an alternative edited later stays an alternative) is only stored as data for metrics. No screen, no reader for now.
- What is done outside the extension, such as retouching or undoing in Word, is not detected, read or sent.
- The optional fields and `proposalText` stay as the way to send it.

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
- `UpdateOutcome = { status: 'updated' } | { status: 'failed' }`, `ProposalOrigin = 'alternative' | 'author'`.
Review entry (shared ledger of `packages/ui`, the legacy ledger and the Obsidian card), all optional so stored reviews still load: `initialText`, `origin`. `initialText` is written on the first change and removed when the initial one is restored.
Panel host: `ResultsPanelDeps.updateSuggestion?(target, text, origin): Promise<UpdateOutcome>`; without it there are no buttons.

S8. Continuity of an inquiry (equal in the three plugins)
1. Stop. While a question is being answered the send button is replaced, in the same place and size, by a normal (not primary) icon button with the StopFilled icon, `aria-label` and title «Detener respuesta». If the send button had the focus, the focus goes to the question field. The field stays writable while waiting: after sending it is empty and what the author types is kept as the next draft; Enter does nothing while waiting. The model selector stays enabled.
2. Reading while it is written. While waiting, under the activity, the text written so far is shown as `<p class="partial">`, plain text without citation numbers or Markdown marks. If the author is at the end (less than 40px), the view follows the text; otherwise it does not move.
3. An interrupted attempt stays in the conversation under its question, with: the activity; then, if something was written, `partial` with the mark «Respuesta incompleta» and the text, no citations, sources or alternatives; then the notice. Activity: the step that was cut shows the Dismiss icon and its running label without «…» followed by « · sin terminar»; the summary row shows the Dismiss icon and «Sin terminar · MODEL · TIME» and unfolds as always. With no step at all, a plain summary line: Dismiss icon and «Sin respuesta · MODEL», or «Reintento sin respuesta · MODEL» when a retry wrote nothing and the text of the earlier attempt is still shown (a retry that writes nothing keeps the earlier partial text). MODEL is the display name of the model used in that attempt; without announced models, omit it and its separator.
4. Notice. Box with icon and semibold title, optional help, buttons.
   - stopped: neutral box, StopFilled, «Detuviste la respuesta»; button «Reintentar».
   - connection: warning box, Warning icon, «Se cortó la conexión»; help «Comprueba la red y que el Hub siga abierto.»; primary «Reintentar».
   - quota: warning box, «Cuota de PROVIDER agotada» («Cuota agotada» without a provider name); while the selected model belongs to the same provider (`provider/model` id prefix): help «Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub.», primary «Cambiar modelo» (focuses the selector and opens it where the host allows, `showPicker` when it exists) and a normal «Reintentar». With a model of another provider selected: no help, no «Cambiar modelo», primary «Reintentar con MODEL».
   - In any notice, when the selected model is not the one that failed, the retry button says «Reintentar con MODEL» and is primary.
   - Any other failure: the same warning box with the present texts as title («No se pudo obtener la respuesta» / «Selecciona un modelo para las consultas en Stylistic Hub.») and «Reintentar».
   - Retry icon: ArrowClockwise. Buttons may wrap to several lines.
5. Retry repeats the same question (web permission included if that attempt had it) with the selected model, in the same conversation, and replaces the failed attempt; question bubble, history and draft are kept. Nothing ever retries or changes model by itself. When another question follows a failed attempt, that attempt shows its partial text and one small line «TITLE.» instead of the box.
6. Kinds. `quota` and `connection` are the Hub's problem codes; no answer from the Hub at all (network failure, status 0) is also connection.
7. Announcements in the polite region: «TITLE. La respuesta quedó incompleta. Puedes reintentar.» (without the middle sentence when nothing was written) and, on changing the model with a failed last attempt, «Reintentar usará MODEL.» After an interruption the view goes to the end so the notice is visible; if the focused element disappeared, focus goes to the retry button.
8. Model selector: a native select with two groups. «Predeterminado del Workflow»: one option «MODEL (Workflow)». «Solo en esta consulta»: the other models. When a temporary one is chosen, under the row: «Solo en esta consulta.» and a link button «Volver al del Workflow», which returns to the default. «(habitual)» disappears.
9. «No buscar» leaves in the conversation an answer whose activity is one line with the Dismiss icon, «No se buscó en la web», and the text «De acuerdo. Me quedo con las fuentes de confianza.»; announced «No se buscó en la web.»; nothing is sent to the Hub. If the author asks something else without answering the permission, the box becomes a small line «Seguiste sin buscar en la web.»
10. Card: under the feedback field, a small line «No cambia la propuesta ni abre una consulta.»
11. The error line above the question field disappears: failures live in the notice.
```css
.partial { display: grid; gap: 4px; width: 100%; color: var(--colorNeutralForeground2); white-space: pre-wrap; }
.partial-mark { font-size: Base200; line-height: Base200; font-weight: Semibold; }
.notice { display: grid; gap: 8px; width: 100%; padding: 12px; border: 1px solid var(--colorStatusWarningBorder1) /*#fdcfb4*/; border-radius: Medium; background: var(--colorStatusWarningBackground1) /*#fff9f5*/; }
.notice-title { display: flex; gap: 8px; font-weight: Semibold; }   .notice-title svg { color: var(--colorStatusWarningForeground1) /*#bc4b09*/; }
.notice.stopped { border-color: var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); }   .notice.stopped svg { color: var(--colorNeutralForeground3); }
.notice .btn { white-space: normal; }
.scope { display: flex; flex-wrap: wrap; align-items: center; gap: 0 4px; }  /* small text: Base200, colorNeutralForeground3 */
.link { min-height: 24px; padding: 0 2px; border: 0; border-radius: Medium; background: transparent; color: var(--colorBrandForeground2); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
```

### Hub contract (another writer is building it now; all optional, older Hubs lack it)
- `GET /inquiries/progress/{progressId}` -> `{ steps, partial?: string }`, `partial` = answer text so far.
- `DELETE /inquiries/progress/{progressId}` -> 204: stops the question on the Hub, which stores nothing. Obsidian cannot abort requests, so the three plugins use this call. Stop is immediate in the panel: do not wait for it, ignore its result and ignore the late reply of the stopped question.
- `POST /inquiries` problem codes `quota` and `connection`.
- `availability.models[].provider?: string`, display name.
- `POST /feedback` optional `consulted: true`, sent only when `proposalText` was announced (same gate as `proposal`). The review entry keeps an optional `consulted` once a question about that suggestion was answered, so it survives reopening; it is only data, no screen.

## Tasks

- [x] T1 | S6, shared names | worker | Base: core, entry fields, host interface, access retry | Risk: item 3 | e56f6c5
- [x] T2 | S1, S2, S7 | worker | Shared card and Obsidian, end to end | e1dd9a3, eb1e79b
- [x] T3 | S1-S4 | worker | Word: one step, remove the recovery, real run | Risk: item 1 | 72fdbe6, 236c627, 870892c
- [x] T4 | S1-S4, S7 | worker | Word before 2024: one step, remove the recovery, card | Risk: item 1 | cf2e427
- [x] T5 | S5 | worker, Hub | done as far as learning goes; left: store whether the suggestion was consulted, if it is not stored yet | stylistic-hub a084353, 002b275, 598615b
- [ ] T6 | S1-S7 | verifier | Real use of the three plugins (Word, Word 2016 included, Obsidian), both directions of compatibility; then the standard code review. No judges for code: they are for the parent's plans.
- [ ] T7 | S4 | worker | Word 2016 VM that can be created again with one command; administrator rights only to create it
- [x] T8 | S7, S8 | worker | S8: core, hub-client and shared panel in Word and Obsidian; S8 hub contract; S3 shared part (packages/core, packages/ui, Obsidian). Word before 2024 draws the shared session. | 6837f16, 1545d6a, 514f322, e1dd9a3, cf2e427, 6f385fc

Acceptance for T8: what is in S8 is built, demo pieces apart; what is not in them is removed.

Tests are written per functionality the author can use (edit, restore, accept, reject, ask, stop, retry), never per variable, branch or helper; tests of deleted pieces are deleted. VM and lab tools are deprioritized.

Word 2016 proof (the T6 part and T7) is legacy compatibility: important, but not blocking for the rest; it does not hold back Word, Obsidian or the Hub. Only the release of the old plugin waits for it.

Integration: `44d59d6` (2399 tests). Hub suite: 3519 tests.

Limits agreed with the user: one git worktree per writer; complete assignments, back only with the gate's quick checks and the coverage of their files passing; one verification, one correction round, one beta. Before passing eight assignments the parent stops and says why.

## Known limitations

- Another person's tracked changes inside the same mark are not handled when the proposal is edited from the panel.
- If Word accepts the change but saving the stored review fails, and the pane is closed before any other action, reopening shows the previous proposal; the document is right.

## Log

L1. «Dime, qué es lo que falta de la feature completa.» «los tokens no son infinitos, te necesito a ti para organizar» «los gates no se pueden tocas» «quiero confirmar que si tu ideas es crear worktrees para paralelizar el bloque grande que falta y las correcciones pendientes, mientras sigues orquestando, verdad?» «[continue]»
L2. Parent's choices, open to change: a missing mark on an intact original goes back to `from`, not to `to`; «Usar» only on cards with a mark; 5 seconds between attempts.
L3. User decision: «Tres plugins y compatibilidad del Hub (recomendado)» — one correction round, one beta, then the user's QA; T6 stays open.
L4. Verifier failures through real composition with fake ports: (1) after a ledger save rejection, editing celeste→turquesa wrote the mark and announced success while the stored ledger stayed celeste; a failed checkpoint must stop before the mark write preserving memory and stored state, and a failed final persistence must not announce success and must preserve S3 recovery. (2) after changing to turquesa, an external replace with esmeralda followed by accept delegated instead of refusing with zero resolution and feedback; missing marks and checkpoint mismatches must also refuse, while untouched beta.3 cards keep zero new reads and mismatched-anchor/partial Markdown behavior is preserved without comparing the raw anchor. (3) Ctrl+Z to celeste then accept twice updated the ledger but the visible card stayed turquesa and the second accept used unseen text; S3 recovery conflict reached only the console and a missing-mark conflict became resolved-outside. Shared UI synchronizes through the conflict error shape (`status: 'conflict'`, optional `text` only for a known proposal); Word persists interrupted conflict as non-actionable closed `proposal-conflict` with no document writes or feedback, one notice, and stable on reopen.
L5. Actual Word evidence (Word 16.0.20625 installed, not the Word 2016 VM; synthetic temp copies, own `/x` processes, lab manifest only during the run, port 3010, cleanup verified). Current Word plugin at `44d59d6`: five S3 start/recover rows, Ctrl+Z then one refusal before accept, external edit conflict, and two neighbours in one paragraph all passed; the pre-correction row 4 was resolved outside and row 5 was pending; both are corrected here. Legacy compiled ES5 in the same Word with tracking off: mark three suggestions (bold, comment, two in one paragraph), change, restore, change again, accept one and reject another, save, reopen and read, and missing mark with intact original put back all passed; neighbour text stayed untouched and paragraph XML matched ignoring `w:rsid*`. Saving rewrites `w:rsidR`/`w:rsidRDefault` on untouched paragraphs; paragraph `getOoxml()` returns the whole package.
Correction commits: shared UI `08747eb`, legacy `6fa195c`, Hub `3f76d8e`.
L6. User decision: «Sí, corregir solo estos casos». Obsidian `36a9fcf`; Word `d2b8ba1` requires a saved checkpoint and stops decisions on changed marks. Real Word proof at `d2b8ba1`: externally changing the original `azul`→`gris` while a changed card kept proposal `celeste` read as present, proposal `celeste`, originalText `gris`, original `intact`; the real adapter never emits explicit `changed` for a present wrapper. Before the fix, saving `turquesa` reported updated and guarded accept/reject resolved (`celeste` / `gris`); valid mismatched-anchor `The  old phrase` vs anchor `The old phrase` and partial Markdown `Otro *poco* de texto` stayed valid. The original guard now compares `originalText` with the anchor using placement's whitespace-insensitive equivalence, also refuses explicit `changed`, and stops before writes, resolution, feedback or adoption. T6 remains open.
L7. 2026-12-30. «estos errores de los errores no son aceptables como los dices»
L8. 2026-12-30. «no me cargues esa responsabilidad a mí porque no debería ser mía» «tenemos que tener paridad entre las funcionalidades de todos los plugins» «Tampoco puedo permitir que se corrompan datos eso sería el peor escenario que nos podría pasar» «vas a tener que analizar mientras documentas porque la ventana de contexto es tu peor enemigo»
L9. 2026-12-30. «¿Por qué de esos mock-ups de pronto hay tanta sobreingeniería?»
L10. 2026-12-30. «Modifico en el track changes del Word y luego la acepto. Se acepta tal como yo le edité. Claro, no queda registrado en el hub, pero tampoco me ha destruido la vida, ni el documento, ni se ha corrompido nada.»
L11. 2026-12-30. On another person's change inside the mark: «si eso pasa, qué pena, pero a mi ni me afecta ni importa.» «Si la tienes no me importa aplicarla, sino, ni gastaría tokens en eso. stylistic está pensado para reemplazar a un editor normal.»
L12. 2026-12-30. On Word 2016: «No, lo vamos a hacer funcionar allí.» «hay que probarlo en el word.» «necesitamos poder recrear la VM para testing si es necesario volverla a crear en el futuro, marcando que se necesita admin para conseguirlo»
L13. 2026-12-30. Facts: the first version was wrong because it removed the mark and made another in about eight steps; all the recovery came from that. In a synthetic document it deleted another author's insertion. Judgment Day round 1 rejected the first redesign with 23 severe findings (18 and 5). Two real-Word runs were measured with their result tables in brief: the first run passed the five S3 rows, Ctrl+Z then accept, external edit and neighbours, and legacy mark/change/restore/accept/reject/save/reopen/put-back; the second run passed the six update transitions accept/reject, outside changes and comments in the complex case, shape detection without writing, one undo, save/reopen and second change, tracking on/off, and modern baselines, while legacy resolve/updateMark failed on nested `w:sdt` and left foreign changes untouched. Nothing of this was in the published betas.
L14. 2026-12-30. «lo del word 2016 es compatibilidad legacy, importante sí, bloqueante para lo demás, no.»
L15. 2026-12-30. «Lo que está en las maquetas es lo que yo evaluaré. Si algo no está, no lo aprobaré. Así de simple. Si algo está demás, tampoco lo aprobaré.»
L16. 2026-12-30. «Aprende lo que tenga la tarjeta en el momento que rechazaste.»
L17. 2026-12-30. «El investigador debe saber lo que tenga la tarjeta en ese momento. Como es lógico y natural. Hay que hacer que suceda.»
L18. 2026-12-30. «Lo que hagan por fuera de la extensión no es nuestro problema.»
L19. 2026-12-30. «de momento, guarda datos»
L20. 2026-12-30. «SIempre hacen microtesting. Si puedieron harían un test por cada variable en lugar de funcionalidad.»
