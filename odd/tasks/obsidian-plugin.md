# Obsidian plugin — first version

Objective: a Stylistic module for Obsidian that reviews the open note against the hub and lets the author accept or reject each suggestion. Branch `feature/obsidian-plugin`. Delivery strategy: ask-on-risk.
Test runner: `bun run verify` in `plugins/obsidian` (type check with `bun check`, tests with vitest); root `bun run verify` before pushing.

## Specs

- **S1 — One note.** "la idea con Obsidian es que trabaje exclusivamente con el texto de una nota. No le vamos a dar capacidad de leer carpetas ni nada por el estilo." The plugin analyses the note open in the active editor and nothing else.
- **S2 — Visual mark only.** User's choice: "Solo marca visual". The note's file does not change until the author accepts a suggestion. A pending suggestion shows as a highlight in the editor and as a card in the plugin's pane. Accepting writes the replacement into the note; rejecting removes the highlight and leaves the text as it was.
- **S3 — First version scope.** User's choice: "Núcleo primero": "Analizar la nota abierta, ver las sugerencias resaltadas y como tarjetas, aceptar o rechazar cada una, y retomar la revisión al reabrir la nota. Con los ajustes de perfil de análisis e instrucciones de corrección, que ya viven en el hub." Not in this version: "analizar solo una selección, comentario de feedback por sugerencia, filtros por severidad y estado, descartar en lote con deshacer, y el envío de fallos al hub." The user added: "no descarto la otra, pero quiero ver primer esta".
- **S4 — Like Word, developer mode.** "igual el plugin de Word no está desplegado realmente [...] Lo que hemos hecho es un bypass del modo desarrollo para que el plugin se instale en modo desarrollo dentro de cada máquina. Plantéalo en principio de la misma forma con los siguientes plugins." The hub installs the plugin into a vault; no store. "si es que el usuario tiene que activar lo de plugins de comunidad en la opción, pues podemos hacer un pequeño onboarding con Obsidian para que lo haga antes de instalarlo."
- **S5 — Stores last.** "eso de las tiendas quiero dejarlo un poco para el último, no ahorita."
- **S6 — Spanish.** "realmente el addon está específicamente dedicado al español". Every text the author sees is Spanish, taken from `@stylistic/design` where the text already exists.

Facts observed on 2026-12-17 (Obsidian 1.14.4, isolated instance) that the specs rest on:

- `requestUrl` reaches `https://localhost:41730` and accepts the hub certificate; renderer `fetch` is blocked by CORS; Node `https` rejects the certificate.
- A page served by the hub cannot be shown in a pane (`x-frame-options: SAMEORIGIN`): the plugin has its own interface.
- A plugin copied into `<vault>/.obsidian/plugins/<id>/` loads only after the author clicks "Trust author and enable plugins" (once per vault).
- The hub can hand the token over by writing the plugin's `data.json`: `onExternalSettingsChange` fires.
- A CodeMirror 6 mark decoration registered with `registerEditorExtension` leaves the file unchanged and moves with the text as the author types; `editor.replaceRange` changes the file.

Assumptions (mine, not the user's): the interface follows Obsidian's own look (its CSS variables, light and dark) and has no approved mockup yet; the review state is kept in a file of its own in the plugin folder, because the hub rewrites `data.json`; a renamed note loses its saved review in this version.

## Tasks

- [x] T1 (S1, S2, S3, S6) delegated (context backstop) — `plugins/obsidian`: build, pane, analysis of the open note through `@stylistic/hub-client` over `requestUrl`, highlights, cards, accept and reject, saved review restored on reopening, settings for profile and correction instructions.
- [ ] T1b — wire the dharness gate (lint, audit, coverage tiers) for `plugins/obsidian` like the other plugins; today it has type check and tests only.
- [ ] T2 (S4) — hub: a module kind for Obsidian, install into a vault, token in `data.json`, onboarding for the trust click. Needs a map of the hub first and a decision on its screens.
- [ ] T3 (S4) — release the module from the monorepo and list it in the catalog (beta).

## Log

- **L1 (2026-12-17):** User, after the Word stage: "Sobre Obsidian es un poco de lo mismo, hay que hacer pruebas para saber qué se puede y qué no se puede hacer. Por ejemplo, si es que el usuario tiene que activar lo de plugins de comunidad en la opción, pues podemos hacer un pequeño onboarding con Obsidian para que lo haga antes de instalarlo." Asked whether to start planning the Obsidian plugin: "claro". Chose "Solo marca visual" and "Núcleo primero", then: "no descarto la otra, pero quiero ver primer esta".
- **L2 (2026-12-17):** Hub facts read in its code: the hub token is fixed per install; a module gets a token derived from it and limited to the scopes the module declares, so the token written into a vault is useless on another machine.
- **L3 (2026-12-17):** Map of the hub for T2 (read-only, by an explorer; file references are in stylistic-hub). Generic to any module: `kind` is a free name in the schemas, the catalog check, download, verification, install into `components/<id>/<version>/`, state, history, uninstall, channels, the `requires.api` gate, and the Library card with install, uninstall and channel. Welded to Word: only `office-addin` is served and given a token (`module-switch.helpers.ts:28`), a module must have `manifest.xml` with `<Version>`, the health check asks for `manifest.xml` and `taskpane.html`, the token reaches the module only as a meta tag in `taskpane.html`, the Word registration is the only step after an install, and the Library names and "works with" texts are Word's. A module of another kind installs without error and then sits unused. Scopes come from the signed `requires.scopes`. The main process holds the hub token but may not import the backend's `moduleToken`. A request without `Origin` and with a valid token appears to pass (no test found for it).
- **L4 (2026-12-17):** T1 written by a delegated writer. Observed in an isolated Obsidian 1.14.4 with canned hub answers: three suggestions gave three highlights and three cards with the note file byte-identical; accept wrote the proposed word to disk; reject left the text; typing before a highlight moved it with its word; after disabling and enabling the plugin and reopening the note the cards and the pending highlight came back; with an invented token `GET /status` reached the real hub through `requestUrl` (401). `bun run verify` in the plugin (6 tests) and at the root: exit 0. The writer also sent one `GET /preferences` to the real hub with the invented token (401), outside its brief. Writer decisions kept: one paragraph per non-blank line; a document id generated per note and kept with its review; `reviews.json` and `preferences.json` in the plugin folder; the card shows the hub justification. Parent change after review: the original text in a card is red without strikethrough, as in the Word add-ins.
