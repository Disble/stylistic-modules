# Editorial sources in the panels: citations, activity and web permission

Branch: `feature/editorial-sources`, from `feature/editorial-inquiry` (40e0ab8). Local commits only.
Workspace scope: `../openspec/changes/editorial-inquiry`, task 3.2 without alternatives. Hub side: `stylistic-hub/odd/tasks/editorial-sources.md`.

## Specs

S1. "Show actual tool activity, a summary, numbered citations and inspectable sources." (proposal.md:17)
S2. "THEN the plugin MUST identify the supporting source and allow inspection." (spec.md:27-30)
S3. When the author declines: "THEN the investigator MUST NOT search the open web and MUST disclose the limitation." (spec.md:22-25)
S4. Approved mockups `stylistic-hub/design/editorial-query/07-fuentes.html`, `08-actividad.html`, `09-investigacion.html`: `[n]` buttons in the answer, "Fuentes (N)" that opens a list with number, title, kind and "Ver original"; collapsed activity summary; "Buscar en la web" / "No buscar" with "El permiso vale solo para esta pregunta." The mockups contain private text: copy controls and labels only.
S5. Same behavior in Obsidian, Word and Word before 2024 (ES5, IE11).
S6. User comments on the screenshots, both panels side by side: «negrita no se renderiza debe renderizar estas etiquetas si las usas»; «diferentes gaps» (question to buttons of the web prompt); «diferentes backgrounds» (the source reached from a citation); «deferentes tamaño de letra y bold» ("Pregunta sobre este cambio").

## Hub contract

- Request, both variants: optional `allowWeb: true`. Sent only after a reply with `webSuggested`, never by default, so an older Hub never sees it.
- Reply, all optional: `sources: [{number, title, url, kind: 'specialist' | 'web', consultedAt?}]`, `activity: [{tool, query, outcome: 'ok' | 'error', durationMs}]`, `webSuggested: true`. An older Hub omits them and the panel looks as it does today.

## Design

- Permission: "Buscar en la web" sends the same question again with `allowWeb: true` in the same thread. The new turn does not repeat the question on screen: it says that the author allowed the web. "No buscar" only hides the prompt; nothing is sent.
- The prompt belongs to the last turn. Asking something else also leaves it unanswered and hides it.
- Only http and https links open, in the system browser. A `[n]` without a matching source stays plain text.
- The answer shows bold and italic: `**x**`, `*x*`, and the bare tags `<b>`, `<strong>`, `<i>`, `<em>`. Core splits the text into parts and the panels draw them as nodes. Never `innerHTML`. Unpaired marks, tags with attributes and every other tag stay as visible text.
- The modern panel is the visual reference. Word before 2024 matches its sizes, weights, gaps and selected-source background.
- Shared pieces in core: `splitCitations`, `inquiryActivityLabel`, `InquirySession.canAllowWeb`, `allowWeb()`, `declineWeb()`.
- Same words in every panel: "Fuentes (N)"; kind "Fuente especializada" / "Página web"; "Ver original"; citation button named "Ver fuente N: <title>"; activity summary "Actividad (N)"; prompt "¿Quieres que busque en la web?" with "Buscar en la web", "No buscar" and "El permiso vale solo para esta pregunta. La búsqueda se envía a Exa."; repeated question shown as "Permitiste buscar en la web para esta pregunta."
- A citation button opens the sources list and moves focus to that source. "Fuentes" and "Actividad" start collapsed.

## Tasks

- [x] T1 | S1-S3, S5 | worker | Client and shared session: sources, activity, permission | commit: the one that adds this file
- [x] T2 | S1-S5 | worker | Modern panel in Word and Obsidian | commit: 4a10ade
- [x] T3 | S1-S5 | worker | Word before 2024 | commit: 508f519, 797a801
- [x] T4 | S1-S5 | verifier | Independent review, Edge at 280, 320 and 420 px, `ui-review` | commit: dc1e44a
- [x] T5 | S6 | worker | Bold and italic in answers; same sizes, gaps and backgrounds | commit: the one that checks this item

## Log

L1. User: «recupera la sesión y continúa; pero estamos un poco escasos de tokens en esta ronda, así que te voy a pedir que deleges a workers un poco más en donde puedas»
L2. T1 2a6da34, 8f9c491. T2 4a10ade. T3 508f519, 797a801. Edge with synthetic data found that the draft vanished while the web search ran; fixed before the commit.
L3. T4 first review stopped by a provider quota without a verdict. The user changed the verifier to claude-bridge/claude-opus-5-6 and asked to launch it again. Verdict on 797a801: permission holds; two blockers. Fixed test-first: the web-pending flag was one slot shared by all cards; "Ver original" threw in modern Word without `openBrowserWindow`; a failed new question brought back the previous prompt; RAE dates (day first) were read as month first; repeated source numbers; different button styles; one outdated sentence and nine corrupted test lines. Left as before this feature: each panel places the error message in its own spot.
L4. Not proved: real Word, Trident and Obsidian, a real model, and what Word Online does with the link.
L5. T4 focused recheck of dc1e44a: every finding closed, no regressions, no blockers. Minor and accepted: IE11 ignores `noopener`, so a page opened from the old fallback keeps `window.opener`. Suites run on 797a801: 1,952 passed; after the fixes the changed packages passed again in the worker run (core 129, hub-client 29, UI 632, Word 784, Obsidian 146, legacy 237). Local commits only, nothing published.
L6. User, on the image with both panels: the four comments quoted in S6. The `<b>` was test text to prove that HTML is not executed; the need for visible emphasis is real, since the model may write it and the RAE text uses `*x*`.
L7. T5 measured in Edge at 320 px: 15 texts with the same size, weight, line height and color in both panels, and the same gaps; the full flow passes at 280, 320 and 420 px. A leading asterisk (`*dijistes`, an ungrammatical form) stays visible instead of opening italics. Also fixed: a general width rule cut the Word before 2024 panel to 288 of 320 px. The color and layout of "Sobre esta tarjeta" still differ, as before this feature.
L8. User on "Sobre esta tarjeta": «no, muestrame la maqueta, cómo está allí?» (rejecting "Original / Propuesta" labels). Both panels now follow the mockup 05: folded, the two texts in red and green; open, title, category, severity, both texts and the justification. The labels stay for screen readers. Thin chevrons in Word before 2024. Checked in Edge, open and folded.
L9. Independent review of dc1e44a..28346fe (openai-codex/gpt-6.3-astra): no security or release blockers. Fixed: the folded card button named a detail that is not rendered. Accepted: emphasis marks nested inside another visible tag, and `***` directly before a starred form. The user authorized the beta: the hub first, then Word, Word before 2024 and Obsidian.
