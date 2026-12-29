# Editorial sources in the panels: citations, activity and web permission

Branch: `feature/editorial-sources`, from `feature/editorial-inquiry` (40e0ab8). Local commits only.
Workspace scope: `../openspec/changes/editorial-inquiry`, task 3.2 without alternatives. Hub side: `stylistic-hub/odd/tasks/editorial-sources.md`.

## Specs

S1. "Show actual tool activity, a summary, numbered citations and inspectable sources." (proposal.md:17)
S2. "THEN the plugin MUST identify the supporting source and allow inspection." (spec.md:27-30)
S3. When the author declines: "THEN the investigator MUST NOT search the open web and MUST disclose the limitation." (spec.md:22-25)
S4. Approved mockups `stylistic-hub/design/editorial-query/07-fuentes.html`, `08-actividad.html`, `09-investigacion.html`: `[n]` buttons in the answer, "Fuentes (N)" that opens a list with number, title, kind and "Ver original"; collapsed activity summary; "Buscar en la web" / "No buscar" with "El permiso vale solo para esta pregunta." The mockups contain private text: copy controls and labels only.
S5. Same behavior in Obsidian, Word and Word before 2024 (ES5, IE11).

## Hub contract

- Request, both variants: optional `allowWeb: true`. Sent only after a reply with `webSuggested`, never by default, so an older Hub never sees it.
- Reply, all optional: `sources: [{number, title, url, kind: 'specialist' | 'web', consultedAt?}]`, `activity: [{tool, query, outcome: 'ok' | 'error', durationMs}]`, `webSuggested: true`. An older Hub omits them and the panel looks as it does today.

## Design

- Permission: "Buscar en la web" sends the same question again with `allowWeb: true` in the same thread. The new turn does not repeat the question on screen: it says that the author allowed the web. "No buscar" only hides the prompt; nothing is sent.
- The prompt belongs to the last turn. Asking something else also leaves it unanswered and hides it.
- Only http and https links open, in the system browser. A `[n]` without a matching source stays plain text.
- The answer stays plain text otherwise; no Markdown or HTML from the Hub is rendered.
- Shared pieces in core: `splitCitations`, `inquiryActivityLabel`, `InquirySession.canAllowWeb`, `allowWeb()`, `declineWeb()`.
- Same words in every panel: "Fuentes (N)"; kind "Fuente especializada" / "Página web"; "Ver original"; citation button named "Ver fuente N: <title>"; activity summary "Actividad (N)"; prompt "¿Quieres que busque en la web?" with "Buscar en la web", "No buscar" and "El permiso vale solo para esta pregunta. La búsqueda se envía a Exa."; repeated question shown as "Permitiste buscar en la web para esta pregunta."
- A citation button opens the sources list and moves focus to that source. "Fuentes" and "Actividad" start collapsed.

## Tasks

- [x] T1 | S1-S3, S5 | worker | Client and shared session: sources, activity, permission | commit: the one that adds this file
- [ ] T2 | S1-S5 | worker | Modern panel in Word and Obsidian | commit: pending
- [ ] T3 | S1-S5 | worker | Word before 2024 | commit: pending
- [ ] T4 | S1-S5 | verifier | Independent review, Edge at 280, 320 and 420 px, `ui-review` | commit: pending

## Log

L1. User: «recupera la sesión y continúa; pero estamos un poco escasos de tokens en esta ronda, así que te voy a pedir que deleges a workers un poco más en donde puedas»
