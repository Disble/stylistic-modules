# Stylistic for Obsidian

Reviews the note open in the editor against Stylistic Hub and lets the author accept or reject each suggestion. One note at
a time: the plugin never reads folders or other notes. A suggestion is a highlight in the editor and a card in the side
pane; the note's file changes only when the author accepts one. Every text the author sees is Spanish and comes from
`@stylistic/design` where the Word add-in already shows the same thing.

## What the author can do

| In the pane | Word add-in equivalent |
| --- | --- |
| **Analizar y sugerir** analyses the whole note, or only the text selected in the editor. The pane shows "Selección activa · N caracteres" while something is selected. A selection analysis replaces the cards inside the selection and keeps the pending cards outside it. | Analyse the document or the selection |
| **Cancelar** during an analysis, with a confirmation; the hub is told to cancel it. | Cancel on the waiting screen |
| Cards with category, severity, original and proposed text, and the hub's justification. Click a pending card to scroll to its highlight. | Result cards |
| **Aceptar** / **Rechazar** (**Entendido** / **Ignorar** for a comment-only suggestion). | Same buttons |
| The speech-bubble button of a pending card opens an optional comment. It is sent to the hub with the accept or reject (`POST /feedback`), only when the accept applied or the reject happened. | Feedback on a suggestion |
| **Consultar** on a pending card asks the hub about that suggestion. See [Questions about a card](#questions-about-a-card). | Same button and panel |
| Chips filter the cards by severity (Alta, Media, Baja) or outcome (Aceptadas, Rechazadas, No aplicadas); a chip shows only while it has cards. A new analysis goes back to **Todas**. | Summary chips |
| **Descartar** on a card that could not be placed, and **Descartar todas** on the "No aplicadas" group. Both offer **Deshacer** for six seconds. | Discard and discard all |
| When an analysis fails the pane shows the title, the cause and a retry button: **Reintentar análisis** sends the note again, **Reintentar consulta** only reads again the analysis the hub already holds. | Analysis error screen |
| Suggestions that could not be placed in the note are reported to the hub's diagnostics log (`POST /diagnostics/apply-failures`) unless the author turns the switch off in the plugin settings. On by default, as in Word. | Apply-failure reporting |
| Renaming a note keeps its saved review. The note's name is sent to the hub with the analysis. | Document title |
| **Revisión terminada** and **Cerrar revisión** once no card is pending: closing erases the cards of the note. | Close review |
| Settings: analysis profile, correction instructions (kept by the hub) and the failure-reporting switch. | Settings |

## Questions about a card

A question never accepts, rejects or changes the suggestion, and never writes to the note.

- **When it is offered.** Only on pending cards, and only after `GET /api/v1/inquiries/availability` answers
  `{"available": true}`. That request carries no card or note text and calls no model. It runs when the pane loads a
  review's cards and when the hub changes the token, not once per card. Any other answer, such as 401 or 404, leaves
  **Consultar** hidden.
- **What is sent.** Opening the panel sends nothing. The first question goes to `POST /api/v1/inquiries` with the card and
  the text around it in the card's own context; each follow-up sends only the thread id and the new question.
- **Citations and sources.** Answers stay plain text (no Markdown or HTML from the hub is rendered). A `[n]` with a
  matching source is a button named `Ver fuente N: <title>`; activating it opens that turn's collapsed `Fuentes (N)` list
  and moves focus to the source. Each source shows its number, title, kind (`Fuente especializada` or `Página web`),
  consultation date when present, and `Ver original`. Only `http` and `https` links open, in the system browser from
  Obsidian's own window. A `[n]` without a matching source stays plain text.
- **Activity.** `Actividad (N)` starts collapsed and lists one line per tool, named by the shared activity helper. A
  failed tool says `No se pudo completar: ...` in the text, so it does not rely on color.
- **Web permission.** When the last answer suggests the web (`webSuggested: true`), the panel asks
  "¿Quieres que busque en la web?" with **Buscar en la web**, **No buscar** and the note that the permission covers only
  this question and that the search is sent to Exa. **Buscar en la web** checks current access like sending and repeats
  the same question in the same thread with `{threadId, question, allowWeb: true}`; the draft stays untouched and the
  panel shows the usual waiting state. **No buscar** only hides the prompt and sends nothing. Permission is never stored
  as a preference; asking another question hides the prompt, and after a failed search the prompt is offered again.
  The allowed turn shows "Permitiste buscar en la web para esta pregunta." instead of repeating the question.
- **What is sent to Exa.** Only after the author allows it, the hub offers its web search tool backed by Exa's hosted
  MCP endpoint. Only the search query leaves the computer to Exa; the note and card are not sent again with the
  permission, the query is kept general (at most 300 characters, never long passages of the note), and found URLs are
  not fetched. Without permission no request reaches Exa. A hub that omits these fields keeps showing answers as before.
- **When it fails.** The draft stays editable and the author sends it again; there is no automatic retry. The panel shows
  "No se pudo obtener la respuesta. Puedes volver a intentarlo.", also when the hub's identity proof fails, or "Selecciona
  un modelo para las consultas en Stylistic Hub." when the hub answers `no_model`.
- **How long it lasts.** Each card has one thread while its review stays in the pane and the card is pending. The plugin
  keeps it in memory only: opening another note or reloading the plugin forgets it.

## Left out on purpose

These belong to Word and have no meaning in a note: the Office ribbon and task-pane registration, the document custom XML
that keeps the review, tracked changes and Word comments (and their switch), the clean-up of Stylistic comments, the
"disable Track Changes" call to action, the green "changes marked in your document" strip and the review-progress summary
(both talk about changes applied as tracked changes), and the animated waiting screen.

## Where things live

Each mini module is a folder (`x/x.ts`, `x/x.constants.ts`, `x/x.helpers.ts`, `x/x.types.ts`, `x/x.test.ts`). Plain modules
carry the behaviour and are tested directly: `review` (card state changes), `filters`, `analysis`, `diagnostics`,
`feedback`, `session` (ties the review of the open note to its editor), `store` and `reviewsFile` (the plugin's own files,
`reviews.json` and `preferences.json`), `noteText`, `selfUpdate`. Obsidian-facing adapters stay thin and untested: `pane`, `notes`,
`editorMarks`, `editorSelection`, `closeReviewModal`, `settingsTab`. `main` wires everything together; its test covers a
token change, which checks again whether questions are available. Every hub call goes through `hubGuard`, which sends it
with `hubAccess` (Obsidian's `requestUrl`, the only transport that reaches the hub).

## Updates

The hub installs a new version by rewriting `manifest.json`, `main.js` and `styles.css` in the plugin's folder, and Obsidian does not notice. `selfUpdate` listens to the vault's `raw` event, waits one second after the last change to those three files, and when the `version` in `manifest.json` differs from the running one it makes Obsidian read the manifest again and disables and enables the plugin for this session (not saved to the enabled list). If an analysis is running it waits for it to end. Changes to `data.json` and `reviews.json` are ignored.

## How the plugin reaches the hub

The address is a constant, `http://127.0.0.1:41732` (the literal loopback address, never `localhost`): nothing in the
vault, `data.json` included, can change it, so a synced or shared vault cannot send the token or a note elsewhere.
`data.json` is read only for `token`; any other key is ignored. The module requires the API `local-v1`, so a hub
whose server does not serve this address refuses to install it.

Before a request carries the token, the hub proves its identity: `GET /hub-proof?module=stylistic-obsidian&nonce=<64
lowercase hex characters, from 32 random bytes>` with no `Authorization` header must answer 200 `{"proof": hex}`, where
`proof` is the lowercase hex HMAC-SHA256 keyed with the module token as UTF-8 text over the message `"hub-proof:" +
nonce`, compared in constant time. The proof is checked at the first request after the plugin loads or the token
changes, and again, with a fresh nonce, before every request that sends text (analysis start, feedback, diagnostics,
preferences, questions about a card). A wrong, missing or failed proof sends nothing else and, outside the questions
panel, shows the usual "No se pudo conectar con el hub" message. When an analysis finds that the hub has no AI provider
and model chosen (`no_model`), the pane shows "Elige un proveedor de IA y un modelo en Stylistic Hub." instead of the
hub's English text. The scopes the module asks for are in
`stylisticModule.requires.scopes` of `package.json`: status, analyses, diagnostics, feedback, preferences, inquiries.

## Checks

`bun run verify` (type check, tests, build), `bun run lint`, and `dharness check` with the files staged.

Real Obsidian pane checks (opt-in, Windows, `tools/e2e`): [e2e-real-hosts skill](../../.claude/skills/e2e-real-hosts/SKILL.md); host state in the [e2e README](../../docs/e2e-real-hosts/README.md).
