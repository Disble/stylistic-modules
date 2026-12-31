# stylistic-addon-legacy

Stylistic for Word, for Word versions older than 2308 (Word 2016 and 2019). It talks to the same hub API as
the main add-in and marks suggestions as tracked changes and comments, using only what those Word versions
have: the WordApi 1.1 requirement set and an Internet Explorer 11 webview (ES5).

The hub offers this module only when the installed Word is too old for the main add-in.

## Build

The Word 2016 test VM, its scripts and its known faults are in [docs/word-2016-vm.md](docs/word-2016-vm.md).

```
bun install
bun run typecheck   # ES5 library, DOM and Promise typings only
bun run test
bun run lint        # ESLint (typescript-eslint and the dharness rules)
bun run build       # or: bun run build:module
```

`bun run build` writes `dist/taskpane.html`, `dist/taskpane.css`, `dist/taskpane.js` (one ES5 bundle, parsed as ES5
before it is accepted) and `dist/manifest.xml`, whose `<Version>` is the package version as `x.y.z.0`. `bun run build` (not `build:module`) also writes the in-Word check: `dist/e2e/e2e.js` and `dist/e2e/taskpane.html`.
Serve `dist/` from a server that answers `POST log` (each step of the check is posted there), sideload the page
in Word 2016 and read the result in the pane.

## Dark theme

The build writes two stylesheets from the same sources: `dist/taskpane.css` with `src/ui/kit/tokens/tokens.css` and
`dist/taskpane-dark.css` with `tokens-dark.css` (and `art-dark.css` for the drawings). When the pane starts it picks the
dark one if the Office theme's body background is dark (`Office.context.officeTheme`); if Word does not report a
theme, the pane stays light. It reads the theme once, so a theme change shows the next time the pane opens.

## Layout

Imports point one way: `lib` <- `domain` <- `hub`, `word` <- `flow` <- `ui` <- `taskpane` (declared as boundaries in
`.fallowrc.json`). Dead code, duplicates, complexity and boundaries are checked with `bunx fallow` and `dharness check`.

The generic widgets are in `src/ui/kit/` (see its README). Their styles and the names of colours, sizes and spacing are CSS files there;
`bun run build` joins them with `src/taskpane/taskpane.css` and resolves the names (`postcss-custom-properties`), because Internet Explorer 11 has no CSS variables.

## Editorial inquiries

After the author asks about a card, the panel shows the answer as plain text with its `[n]` citations as buttons. A citation
opens that turn's collapsed "Fuentes (N)" list and moves the focus to the source, which shows its number, title, kind,
consulted date when the Hub sends one, and "Ver original". "Ver original" opens only http and https links in the system
browser. "Actividad (N)" starts collapsed and lists what the investigator did, marking failed steps in text as well as
colour. A failed or stopped question stays in the conversation with its partial text marked "Respuesta incompleta" and a
notice with the reason and "Reintentar"; the next draft stays writable and is never overwritten, and retrying repeats the
same question with its web permission and the selected model.

While a question is being answered the send button becomes "Detener respuesta", the live steps and plain partial text are
shown, and the author can keep typing the next question (Enter does nothing until the answer ends). The model selector
offers the Workflow default and temporary models under "Solo en esta consulta", with "Volver al del Workflow". When the
last answer offers open-web research, the panel asks "¿Quieres que busque en la web?" with "Buscar en la web" and "No
buscar". "No buscar" sends nothing and leaves the answer "De acuerdo. Me quedo con las fuentes de confianza."; asking
something else without answering the prompt leaves "Seguiste sin buscar en la web.". Only the web search query leaves the
computer, to Exa's hosted endpoint: the card and document are not sent, and the URLs found are not fetched.
