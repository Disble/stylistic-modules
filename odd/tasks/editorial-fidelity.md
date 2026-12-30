# Editorial inquiry: match the approved mockups and send the neighbouring paragraphs

Branch: `feature/editorial-fidelity`, from the published beta (93c6e1d). Hub side: `../stylistic-hub/odd/tasks/editorial-fidelity.md`.
QA rejected the beta. The approved mockups (`../stylistic-hub/design/editorial-query/05` to `09`) are the only visual reference; comparing both panels with each other is not evidence. The mockup files hold private manuscript text: never open them from a worker, quote them or copy them. Everything needed is below.

## Specs

S1. User: «Hay algunas diferencias con los mockups aprobados. La validación de QA es rechazado por no estar igual a los mockups.» Every element in "Reference" has the same size, spacing, font, color, border, radius, icon and state in Word, Word before 2024 and Obsidian.
S2. User, on the activity block: «ni se parece al mockup». An avatar and one line per step: check, text and duration ("Buscó en el DPD · 1,4 s") and a chevron when it has detail. While it works, finished steps stay listed and the running one shows a blue dot, a label with a moving light band and its elapsed time. When it ends, everything folds into one summary line ("Consultó 2 fuentes · 6,6 s") that opens the list; each step opens its detail box. No "Actividad (N)", bullets or "Esperando la respuesta…".
S3. User, on "Fuentes": «background con hover» / «no background con hover». Every toggle shows the neutral hover background of the mockup and keeps its neutral text color.
S4. User: «Durante la planning se habló de que se daría de contexto el párrafo anterior y el siguente por temas de que el agente no puede pedir más párrafos bajo demanda». The first question carries the previous paragraph, the current one and the next one from the document, in the three plugins. Never only the locator fragment of the card.
S4b. User: «no puedes presuponer que ese será el separador en otros textos, sería un error quemar eso en el código. […] Simplemente no puedes asumir un grupo de separadores. Eso sin tomar en cuenta que una cosa es como se ve en el word un separador, otra en obsidian, etc.» The code never decides what is a separator, a heading or a "real" paragraph: no list of marks, no test for letters, digits, capitals, length of a title or style. It sends the document text as it is, in order, blank lines included, and the model reads it.
S4c. User: «Podemos usar ese rango como máximo, pero el mínimo deberían ser párrafos delimitados por saltos de línea […] Si un parrafo terminaría por no entrar en los 500 caracteres lo normal sería no enviarlo, pero aquí caemos en la tabla que hay que armar». The current paragraph always goes whole and is not counted. Each side on its own, block by block outwards; a block is what lies between line breaks; empty lines travel but do not count; a block is never split:

| Next block | Gathered so far | Result |
| --- | --- | --- |
| Fits in 500 in total | any | Take it and go on |
| Does not fit | 150 or more | Leave it out and stop |
| Does not fit | under 150 | Take it whole and stop |
| None left | any | Stop |

The third row keeps "#" or "PARTE 4" from being the only neighbour and answers the paragraph that alone exceeds 500: it goes whole, up to the ceiling below.
Ceiling: 2,000 characters per side, the current paragraph's part included. User: «cómo que presupuesto de 16000? que los tokens de los modelos no crecen en los arboles». It is the only thing that can cut text: at the far end, after the last sentence that fits, never next to the suggestion. The Hub's 16,000 is only its validation of a request, not an amount to fill.
S5. User: «ignorando el mockup y haciendo lo que de la gana sobre animaciones, trasiones, etc.» Motion is exactly: the light band (`sweep`, 1.8s linear infinite), the chevron turn (100ms, `cubic-bezier(0.33, 0, 0.67, 1)`), nothing else on toggles. `prefers-reduced-motion: reduce` removes all of it.
S6. User: «Y que sea transversal a todos componentes involucrados.» Header, card reference, question bubble, activity, answer, citations, sources, web permission and composer.
S7. Composer: placeholder "Pregunta sobre este cambio" inside the field and no visible label (kept for screen readers); a row with the model selector and a 32x32 icon button (send icon, name "Enviar pregunta"). Nothing below that row.
S8. Sources: title, a small line with the kind, the excerpt when the Hub sends one, and the buttons "Volver al pasaje" and "Ver original". Choosing a citation marks the citation, its passage and its source.

S9. User: «hay cosas de los mockups que se pusieron por motivos de mockups/demo, no son y deben ser parte del producto final. Hay que aprender a dicernir qué es demo y qué es producto final.» Never build these:
- Marked by the user: "Repetir demo"; the line "Usa fuentes de confianza; pide permiso para buscar en la web."; the whole empty state ("Escribe tu pregunta sobre este cambio. Aún no se ha enviado nada.", "Cargar conversación de ejemplo" and its caption). Before the first question the conversation area is empty: remove the text the panels show there today.
- Same kind: "Actividad simulada", "Actividad y respuesta simuladas · model", "Resultado simulado", "Paráfrasis ilustrativa, no cita literal. Sin verificar."
Rule: text that explains or drives the mockup itself is demo. Layout, states, motion and controls that act on the author's card are product. In doubt, ask the user before building or dropping it.

Not in this unit: the alternative box and "Usar esta alternativa" of mockups 09 and 10 (next block).

## Reference

Structure of an answer: `.answer > .answer-head(.avatar + activity) + p.cited* + .sources + .permission`. Structure of the pane: `header.consult-head`, `section.ref`, `.consult-body`, `.composer`; the last keeps its place and only the body scrolls. The pane has no padding of its own: the header starts at the very top (49px high including its border). Icons are Fluent 20px regular, except 12px in step lines (check, chevron right) and 15px in the avatar (path `M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z`, viewBox 24, stroke 1.5, no fill). `*Regular` toggles point up when open and turn 180 degrees when closed; step chevrons point right and turn 90 degrees when open.
While running, the reference is folded. A new question scrolls to 8px above its bubble. Durations use a comma and one decimal ("1,4 s").

```css
:focus-visible { outline: 2px solid var(--colorStrokeFocus2); outline-offset: 1px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
#app { height: 100%; display: flex; flex-direction: column; }
.list { flex: 1 1 0; min-height: 0; overflow-y: auto; padding: 20px 16px 8px; }
.toolbar { flex: none; display: flex; justify-content: flex-end; padding: 8px; border-top: 1px solid var(--colorNeutralStroke2); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 5px 12px; border: 1px solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground1); font-weight: var(--fontWeightSemibold); cursor: pointer; transition: background-color var(--durationFaster) var(--curveEasyEase); }
.btn:hover { background: var(--colorNeutralBackground1Hover); }
.btn:active { background: var(--colorNeutralBackground1Pressed); }
.btn.primary { border-color: transparent; background: var(--colorBrandBackground); color: var(--colorNeutralForegroundOnBrand); }
.btn.primary:hover { background: var(--colorBrandBackgroundHover); }
.btn.primary:active { background: var(--colorBrandBackgroundPressed); }
.btn.subtle { border-color: transparent; color: var(--colorNeutralForeground2); }
.btn.icon { width: 32px; padding: 5px; flex: none; }
.btn[aria-expanded="true"], .btn[aria-pressed="true"] { background: var(--colorBrandBackground2); color: var(--colorBrandForeground2); }
.btn:disabled, .btn.primary:disabled { border-color: var(--colorNeutralStrokeDisabled); background: var(--colorNeutralBackgroundDisabled); color: var(--colorNeutralForeground3); cursor: not-allowed; transition: none; }
.wide { width: 100%; }
textarea { display: block; width: 100%; padding: 6px 10px; border: 1px solid var(--colorNeutralStroke1); border-bottom-color: var(--colorNeutralStrokeAccessible); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground1); resize: vertical; }
textarea:focus-visible { outline-color: var(--colorCompoundBrandStroke); outline-offset: -1px; }
textarea::placeholder { color: var(--colorNeutralForeground3); opacity: 1; }
label, .small { font-size: var(--fontSizeBase200); line-height: var(--lineHeightBase200); }
label { font-weight: var(--fontWeightSemibold); }
.small { color: var(--colorNeutralForeground3); }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: var(--fontSizeBase200); line-height: var(--lineHeightBase200); color: var(--colorNeutralForeground3); }
.dot { display: inline-block; width: 6px; height: 6px; margin-right: 4px; border-radius: 50%; vertical-align: middle; background: var(--colorNeutralStroke1); }
.dot.alta { background: var(--colorPaletteRedBackground3); }
.old { color: var(--colorPaletteRedForeground1); }
.new { color: var(--colorPaletteGreenForeground1); font-weight: var(--fontWeightSemibold); white-space: pre-wrap; }
.why { font-size: var(--fontSizeBase400); line-height: var(--lineHeightBase400); color: var(--colorNeutralForeground2); }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.log { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 16px; overflow-wrap: anywhere; }
.log:empty { display: none; }
.empty { color: var(--colorNeutralForeground2); }
.mine { justify-self: end; max-width: 88%; padding: 8px 12px; border-radius: var(--borderRadiusXLarge); background: var(--colorBrandBackground2); white-space: pre-wrap; }
.answer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; justify-items: start; }
.answer-head { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 8px; width: 100%; }
.avatar { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--colorBrandBackground2); color: var(--colorBrandForeground2); }
.avatar svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.5; }
/* Actividad: una línea por herramienta mientras trabaja; al terminar, todo queda en un resumen que se despliega. */
.summary + .steps { padding-left: 18px; }
.step-line { display: grid; grid-template-columns: 12px minmax(0, auto) auto; justify-content: start; align-items: center; gap: 6px; width: 100%; min-height: 24px; padding: 2px 0; border: 0; border-radius: var(--borderRadiusMedium); background: transparent; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase200); line-height: var(--lineHeightBase200); text-align: left; font-variant-numeric: tabular-nums; }
button.step-line { cursor: pointer; }
button.summary { min-height: 26px; color: var(--colorNeutralForeground2); }
button.step-line:hover { color: var(--colorNeutralForeground1); }
.step-line svg { width: 12px; height: 12px; }
.step-line .check { color: var(--colorPaletteGreenForeground1); }
.step-line .chevron { transition: transform var(--durationFaster) var(--curveEasyEase); }
[aria-expanded="true"] > .chevron { transform: rotate(90deg); }
.step-line.live { color: var(--colorNeutralForeground1); font-size: var(--fontSizeBase300); line-height: var(--lineHeightBase300); }
.live-dot { justify-self: center; width: 8px; height: 8px; border-radius: 50%; background: var(--colorBrandBackground); }
.live-label { --band: linear-gradient(100deg, rgba(0,0,0,0.65) 35%, #000000 50%, rgba(0,0,0,0.65) 65%); -webkit-mask: var(--band) 0 0 / 250% 100%; mask: var(--band) 0 0 / 250% 100%; animation: sweep 1.8s linear infinite; }
@keyframes sweep { from { -webkit-mask-position: 100% 0; mask-position: 100% 0; } to { -webkit-mask-position: 0 0; mask-position: 0 0; } }
.elapsed { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase200); }
.step-detail { display: grid; gap: 4px; margin: 2px 0 8px 18px; padding: 8px; border: 1px solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); font-size: var(--fontSizeBase200); line-height: var(--lineHeightBase200); color: var(--colorNeutralForeground2); }
.step-detail dt { font-weight: var(--fontWeightSemibold); }
.step-detail dd { margin: 0; }
.permission { display: grid; gap: 8px; width: 100%; }
.composer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.composer textarea { min-height: 52px; max-height: 120px; resize: none; }
.compose-row { display: flex; align-items: center; gap: 8px; }
.compose-row select { flex: 1; min-width: 0; min-height: 32px; padding: 4px 8px; border: 1px solid var(--colorNeutralStroke1); border-bottom-color: var(--colorNeutralStrokeAccessible); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground1); text-overflow: ellipsis; }
@media (prefers-reduced-motion: reduce) { .live-label { -webkit-mask: none; mask: none; } *, *::before { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
/* Esta propuesta */
.consult { height: 100%; display: flex; flex-direction: column; }
.consult-head { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; padding: 8px; border-bottom: 1px solid var(--colorNeutralStroke2); }
.consult-head h1 { text-align: center; font-size: var(--fontSizeBase400); line-height: var(--lineHeightBase400); font-weight: var(--fontWeightSemibold); }
.consult-body { flex: 1 0 max(128px, 25%); min-height: 0; overflow-y: auto; padding: 16px; }
.consult-body:focus-visible { outline-offset: -2px; }
.ref-why { color: var(--colorNeutralForeground2); }
.consult .composer { flex: none; padding: 12px 16px; border-top: 1px solid var(--colorNeutralStroke2); }
.ref { flex: 0 1 auto; min-height: 45px; display: flex; flex-direction: column; border-bottom: 1px solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); overflow-wrap: anywhere; }
.ref h2 { flex: none; font: inherit; }
.ref-toggle { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 6px 12px 6px 16px; border: 0; background: transparent; text-align: left; cursor: pointer; }
.ref-toggle:hover { background: var(--colorNeutralBackground1Hover); }
.ref-toggle:focus-visible { outline-offset: -2px; }
.ref-toggle svg { margin-left: auto; color: var(--colorNeutralForeground2); }
.ref-toggle[aria-expanded="false"] svg { transform: rotate(180deg); }
.ref-title { font-weight: var(--fontWeightSemibold); }
.ref-short { display: grid; min-width: 0; font-size: var(--fontSizeBase200); line-height: var(--lineHeightBase200); }
.ref-short .old, .ref-short .new { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ref-detail { display: grid; align-content: start; gap: 8px; min-height: 0; padding: 0 16px 12px; overflow-y: auto; }
.ref-detail:focus-visible { outline-offset: -2px; }
/* El campo crece con el texto; donde no se admite, queda en dos líneas con desplazamiento. */
textarea { field-sizing: content; }
.composer textarea { min-height: 34px; }
@media (min-height: 601px) { .composer textarea { min-height: 54px; } }
@media (max-height: 600px) { .consult .composer { padding: 8px 16px; } .composer textarea { max-height: 74px; } }
/* Fuentes: la cita y su referencia comparten número y tono al seleccionarse. */
.answer h3 { font-size: var(--fontSizeBase300); line-height: var(--lineHeightBase300); font-weight: var(--fontWeightSemibold); }
.answer section { display: grid; gap: 4px; width: 100%; }
.cited { line-height: var(--lineHeightBase400); }
.keep { white-space: nowrap; }
.claim.selected { background: var(--colorBrandBackground2); box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.cite { position: relative; display: inline-block; min-width: 24px; padding: 0 2px; border: 0; border-radius: var(--borderRadiusMedium); background: transparent; color: var(--colorBrandForeground2); font-size: var(--fontSizeBase200); line-height: 18px; font-weight: var(--fontWeightSemibold); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.cite::after { content: ""; position: absolute; inset: -4px 0; }
.cite:hover { background: var(--colorBrandBackground2); }
.cite[aria-current="true"] { background: var(--colorBrandBackground); color: var(--colorNeutralForegroundOnBrand); }
.sources { width: 100%; border-top: 1px solid var(--colorNeutralStroke2); border-bottom: 1px solid var(--colorNeutralStroke2); }
.sources-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 44px; padding: 6px 8px; border: 0; background: transparent; font-weight: var(--fontWeightSemibold); text-align: left; cursor: pointer; }
.sources-toggle:hover { background: var(--colorNeutralBackground1Hover); }
.sources-toggle:focus-visible { outline-offset: -2px; }
.sources-toggle svg { color: var(--colorNeutralForeground2); }
.sources-toggle[aria-expanded="false"] svg { transform: rotate(180deg); }
.sources ol { display: grid; gap: 4px; margin: 0; padding: 0 0 8px; list-style: none; }
.source { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 4px; padding: 8px; border: 1px solid transparent; border-radius: var(--borderRadiusMedium); }
.source.selected { border-color: var(--colorBrandStroke1); background: var(--colorBrandBackground2); }
.source.selected .small { color: var(--colorNeutralForeground2); }
.source-n { font-weight: var(--fontWeightSemibold); color: var(--colorBrandForeground2); }
.source-main { display: grid; gap: 4px; }
.source .btn { padding: 5px 8px; }
.source .btn.subtle:not(:hover) { background: transparent; }
.source-title { font-weight: var(--fontWeightSemibold); }
```

Tokens are Fluent web light theme names; the dark theme keeps each host's own values for the same names.

## Contract

All additions are optional, so the published betas and older Hubs keep working.

- `GET /api/v1/inquiries/availability` → `{ available: true, progress: true, models: [{ id, name }], defaultModel: id | null }`. `id` is `provider/model`; `models` lists the usable models of the signed-in providers, no credentials. The client sends the new request fields only when it received these.
- `POST /api/v1/inquiries`, first question and follow-up, accept `progressId?` (16 to 64 characters of `A-Za-z0-9-`, made by the client, new for each question) and `model?` (an `id` of the list; one that is not usable answers 409 `no_model`). The model applies to that question only and never changes the saved choice.
- `GET /api/v1/inquiries/progress/{progressId}` → `{ steps: InquiryStep[] }`, `no-store`, `inquiries` scope, empty list for an unknown id. In memory only; removed when the question ends or fails.
- `InquiryStep`: `{ kind: 'read_card' | 'search_rae' | 'read_rae_entry' | 'search_web' | 'write_answer', state: 'running' | 'ok' | 'error', durationMs, query?, result? }`. `durationMs` of a running step is the time so far. `result` is a short plain text of what came back (entry title, or number of results), never provider error text.
- The steps split the whole time of the question: each ends when the next one starts, one is running until the question ends (lookups made in parallel aside), and a listed step never disappears. `read_card` lasts until the first lookup or until the answer starts. A lookup includes the time the model takes to read its result. `write_answer` starts when the model starts writing the final answer. Without parallel lookups their durations add up to the total. Nothing is invented: a step that did not happen is not listed.
- The reply carries the final `steps` when `progressId` was sent, and they are stored with the turn. It also carries `elapsedMs`, the real time of the question, which the summary shows: lookups made in parallel overlap, so their sum would be longer. `activity` stays as it is.
- `sources[].excerpt?`: up to 280 characters taken literally from what the tool returned for that source, cut at a word, plain text.

The client asks for progress every 500 ms while a question waits, stops at the reply, the error or when the pane closes, and ignores a failed poll. Without `progress` in the availability answer (older Hub) the panel shows one running line, "Escribiendo la respuesta…", in the same style. Without `models` the selector is not drawn and the send button stays at the right.
Texts, running → done: `read_card` "Leyendo la corrección…" → "Leyó la corrección"; `search_rae` "Buscando «q» en la RAE…" → "Buscó «q» en la RAE"; `read_rae_entry` "Leyendo «q»…" → "Leyó «q»"; `search_web` "Buscando «q» en la web…" → "Buscó «q» en la web"; `write_answer` "Escribiendo la respuesta…" → "Escribió la respuesta". Summary: "Consultó N fuentes" (one: "Consultó 1 fuente"; none: "Respondió sin fuentes") + total time.

## Tasks

- [x] T1 | S4 | worker | Previous, current and next paragraph in the three plugins | Risk: item 3
- [x] T2 | S2, S7, S8 | worker | Client and shared session: progress, steps, model choice, excerpts
- [x] T3 | S1-S3, S5-S8 | worker | Word and Obsidian panel
- [x] T4 | S1-S3, S5-S8 | worker | Word before 2024 panel
- [x] T5 | S1-S8 | parent | Same measurement as L2 against the mockups until no difference is left
- [ ] T6 | S1-S9 | verifier | Independent review, new betas, then the user's QA

## Log

L1. User: «Hay algunas diferencias con los mockups aprobados. La validación de QA es rechazado por no estar igual a los mockups.» «Durante la planning se habló de que se daría de contexto el párrafo anterior y el siguente por temas de que el agente no puede pedir más párrafos bajo demanda» «veo muchos problemas pequeños que básicamente ignorando el mockup y haciendo lo que de la gana sobre animaciones, trasiones, etc. Voy a soliticar una evaluación pixel perfect debido a las circunstancias.» «Y que sea transversal a todos componentes involucrados.» «AH, evaludación y corrección. Recuerdas que estas rechazado. Tu obligación es hacer que pase.»
L2. Measured in Edge at 390x740 against mockup 09, same states: 153 differing properties or missing pieces in the shared panel, 141 in Word before 2024. Cause: earlier checks compared the two panels with each other, and the specs had replaced approved pieces with simplified ones.
L3. The document text was never sent: every plugin passed the card's locator fragment.
L4. User, on the comparison image, marked as mockup only: "Repetir demo", the line under the composer and the empty state («también es demo»). S7 had wrongly required that line; corrected before anyone built it.
L5. The first version skipped lines without letters or digits and joined the paragraphs around them. The user rejected it with three examples from Word: a centred "#", "PARTE 4" and "CAPÍTULO 6, XIA" followed by "PARTE 1, …". With that rule "PARTE 4" would have been sent as the previous paragraph. Replaced by S4b.
L6. S4c came from the user after reading that 500 was a minimum. 150 is the parent's choice, not the user's: more than a chapter title plus a part title or two one-line replies, less than a usual narrative paragraph.
L7. 2,000 is the parent's choice after the user objected to 16,000 as the only brake: worst case about 4,000 characters for both sides, sent again in every model round and follow-up.
L8. User: «listo, no estaré disponible, así que sigue trabajando autónomamente en las correciones; me despliegas nuevas betas para probar para cuando regrese». Authorizes new betas (Hub, server and the three plugins, never stable) once the measurement against the mockups is clean and the independent review passes. The user's QA then runs on those betas.
L9. Measured in Edge: shared panel from 153 differences to none visible, Word before 2024 from 141 to none; no overflow at 280, 320 and 420px. Closed after the first pass, not covered by the first table: toggle icons upside down, summary check and chevron, "(habitual)", contents instead of names in "Datos usados", a blank before each citation, passage of the chosen citation only, one line for kind and date.
L10. The open card was not in the first measures. Mockups 07, 08, 09 and 11 show small visible labels "Original" and "Propuesta"; 05 does not. The panels had followed 05 (editorial-sources L8). Now they follow 09, the one the user used to reject the beta. To confirm with the user.
L11. Parent decisions to show the user: the permission note keeps only the mockup's sentence, without "La búsqueda se envía a Exa"; the date of a source goes in its small line.
L12. Two independent reviews (openai-codex/gpt-6.3-astra) of 93c6e1d..9c2143d. Held: no markup or link injection, no demo text, the S4c table in 360 combinations, ES5 types. Reproduced and fixed: Obsidian builds a client per operation and lost what the Hub had announced, so it never showed live steps nor used the chosen model; a question was sent after changing note, closing the pane or losing the permission during the read; a reply without `threadId` became a turn and `null` left the question waiting; a replaced card kept its old conversation; the ceiling could split an emoji; focus fell to the body after sending and when a step arrived; two citations together did not mark their passage; the running time was announced on every tick; in Word before 2024 two citations stayed chosen, two chevrons moved and the IE11 margins were lost.
L13. Independent recheck of 9c2143d..51d9490: malformed replies, announcements, empty summaries and legacy focus and margins closed; Obsidian live steps and model reproduced working. Nine smaller faults reproduced and fixed: the announcement table kept every token; an open card kept polling after moving to an older Hub; Word before 2024 sent after the permission was revoked during the read and dropped identical refreshed cards; two running-time timers survived the pane; the old excerpt had no ceiling; a paragraph with only citations marked an empty passage; focus fell to the body when a question failed. Accepted as in the published beta: leaving a review and coming back starts without its conversation.
L14. Independent recheck of 51d9490..d98533c closed seven of the nine; native review review-0be39a8329663878 approved it with three notes on the same two causes, now fixed: Word before 2024 asked the Hub for its availability only at mount, so a later revocation was never noticed (it asks again when a review is shown, as the modern panel does, and only the last answer counts); live steps did not come back after the permission or the progress returned. Its focus also fell to the body when a question failed. Accepted: no extra request before each question, because the Hub refuses a question without permission and runs on the author's computer.
L15. The browser measurement of e8bbcc5 found two "Consultar" buttons per card in Word before 2024: asking again appended a second row. One row per card now, and the Hub is asked once per review instead of once per decision.
L16. Independent recheck of d98533c..f0f744f: polling, legacy focus and conversation flows closed. Fixed: an older overlapping availability answer overwrote the announcement, and Word before 2024 could send while the permission of a new review was still being asked. Native review review-32bf693893d7e277 approved it. Known and left as they are: a failed availability request hides the entries until the next review; a refresh takes the focus from a focused "Consultar" in the modern panel, as in the published beta; an in-flight progress read that hangs delays the resumed steps.
