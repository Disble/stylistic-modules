# Real-Word task-pane check: process notes for the in-house E2E library

Scope of these notes: what I actually ran in real Word 16.0.20625.20254 on
branch `feature/category-filters` (`401f19b`), checking the category/state
filters (S1–S12) and the whole-pane scroll fix. No product code was changed.
Guesses and untested proposals are marked as such.

The scripts used here lived under `dist/real-host/word/lab-src/` and
`dist/real-host/word/server.cjs`; the manifest templates were
`dist/real-host/word/manifest-{pane,setup}.xml`. That folder is ignored by Git
and is not kept, so the essential code is included in this note.

## 1. The sequence that worked, from nothing to a usable page

Working directory: the worktree root. All generated files stay under the
ignored `dist/real-host/word/` directory.

1. Build the real task pane of this worktree (production webpack build from
   `plugins/word`) into the ignored tree, so nothing is written into
   `plugins/word/dist`:

   ```bash
   cd plugins/word
   node node_modules/webpack/bin/webpack.js --mode production \
     --output-path <worktree>/dist/real-host/word/pane
   ```

   This took about 42 s and emitted `taskpane.html`, `taskpane.js`,
   `react.js`, `polyfill.js`, CSS and `assets/*.png`.

2. Build the setup probe (a separate lab page that seeds the synthetic
   document through the production adapter and ledger code) into
   `dist/real-host/word/lab/` with
   `dist/real-host/word/lab-src/webpack.setup.config.js`:

   ```bash
   cd plugins/word
   node node_modules/webpack/bin/webpack.js --mode production \
     --config <worktree>/dist/real-host/word/lab-src/webpack.setup.config.js
   ```

   It took about 8 s and emitted `setup.html` and `setup.js`.

3. Start the local stand-in Hub + static file server on **127.0.0.1:3012**
   (`https://localhost:3012/`). It uses the already-installed Office local
   development certificate at `~/.office-addin-dev-certs/localhost.{crt,key}`.
   Ports 3000, 3010 and the installed Hub ports 41730–41732 were left alone.
   Readiness: `curl -sk https://localhost:3012/health` returns `ok`.

   The server serves the built pane files from `/`, injects the hub token meta
   tag into `taskpane.html` (the pane only reads it from the document; there is
   no query flag), serves `/setup.html` and `/setup.js`, and answers
   `/api/v1/*`. All requests are appended to `logs/access.log` and
   `logs/api.log`.

4. Make the scratch document and register the lab manifest:

   - Copy `.claude/skills/word-automation/assets/word-template.docx` to
     `dist/real-host/word/run/category-filters-check.docx` (hash the template
     before and after the copy; it stayed equal).
   - Patch the copy with
     `uv run python -I .claude/skills/word-automation/assets/embed-lab-pane.py <doc> 9e9b0fbe-a432-48ec-b9b0-bb413072c236`.
     This replaces the production webextension id with the lab id and sets
     `visibility="1"`, so the lab pane opens with the document.
   - The lab manifest id is
     `9e9b0fbe-a432-48ec-b9b0-bb413072c236`. **Assert that this value does not
     exist yet** under
     `HKCU:\Software\Microsoft\Office\16.0\WEF\Developer`; only then register
     `manifest-setup.xml` (or `manifest-pane.xml` for the next phase) as the
     default value for that id. Never overwrite an existing value.

5. Seed the synthetic document (setup phase):

   - Register `manifest-setup.xml` under the lab id. Its `SourceLocation` and
     `Taskpane.Url` both point to `https://localhost:3012/setup.html`.
   - Launch our own Word process:
     `Start-Process WINWORD.EXE -ArgumentList '/x', '"<doc>"' -PassThru`.
     `/x` is required; a normal launch is absorbed by the user's Word.
   - Wait up to 180 s for `logs/lab-seed.log`, posted by the setup page to
     `POST /lab-log?action=seed`. While waiting, if our process's main window
     title is `WebView Stop On Load`, post `WM_COMMAND` (`0x111`) with
     `wParam=1` to our own window (`PostMessage`) to accept it. This happened
     only on dev-pane launches.
   - The setup probe checks the document is empty, inserts 39 pending paragraphs,
     applies 39 pending suggestions with production
     `applyAnalysisSuggestions`, records the 61-entry ledger with
     `ReviewLedgerRepository`, marks 6 accepted and 6 rejected entries, saves
     the document, and uploads its log. Expected log:
     `seed done specs=61 pendingApplied=39 controls=78 wrappers=39 restore=restored counts={"pending":39,"accepted":6,"rejected":6,"apply-failed":10}` and `ACTION seed PASS`.
   - Close **only** that Word PID through its own document
     (`BindToMoniker(doc)`, verify `FullName`), `Close(0)`, `Quit(0)`; wait up
     to 25 s; force-stop only the same PID if it survives; remove `~$` lock
     files with retries; unregister the lab manifest id.
   - Wait about 2 s before the next Word launch so the WebView2 profile is
     released.

6. Open the real pane (pane phase):

   - Register `manifest-pane.xml` under the same lab id. Its `SourceLocation`
     is `https://localhost:3012/taskpane.html`; `AppDomain`, icon URLs and
     support URL are all `https://localhost:3012`.
   - Record the current line counts of `logs/access.log` and `logs/api.log`.
   - Set the environment variable **in the launching PowerShell process only**,
     start Word `/x "<doc>"`, and remove it immediately afterwards:

     ```powershell
     $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9417 --remote-allow-origins=*"
     $proc = Start-Process WINWORD.EXE -ArgumentList '/x', "`"$doc`"" -PassThru
     Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
     $proc.Id | Set-Content logs/word.pid
     ```

     This gives that Word process's WebView2 a CDP endpoint on
     `http://127.0.0.1:9417`; other Word processes are not affected. Use a
     free port (9417 here; 9333 was already occupied by another process).
   - Wait up to 90 s for **all three fresh signals**:
     1. a new `GET /taskpane.html` line after `accessBefore` in `access.log`,
     2. a new `GET /api/v1/inquiries/availability` line after `apiBefore` in
        `api.log`,
     3. `GET http://127.0.0.1:9417/json/version` answers and
        `/json/list` contains `type=page` with URL starting
        `https://localhost:3012/taskpane.html`.
     Checking all three matters: old log lines or an old/other target give a
     false “ready”. Once the pane was briefly listed with an extra target for
     the installed add-in (`https://localhost:41730/...`); select only the
     `3012` URL and never evaluate or interact with any other target.
   - Connect Playwright with
     `chromium.connectOverCDP("http://127.0.0.1:9417")` and pick the page by
     URL prefix:

     ```js
     const browser = await chromium.connectOverCDP("http://127.0.0.1:9417");
     const page = browser.contexts()[0].pages()
       .find(p => p.url().startsWith("https://localhost:3012/taskpane.html"));
     ```

   - All interaction after that uses Playwright locators/`evaluate`, mouse
     wheel over the page (`page.mouse.wheel`), and DOM measurement. No
     `SendKeys` and no global mouse/keyboard.

7. End the run (always, in a `finally` and again as a final check): close only
   our Word PID, remove only the lab manifest value, stop the server, delete
   `~$` locks, and verify the baseline user Word PIDs are unchanged.

## 2. Pieces worth keeping

### 2.1 Stand-in Hub + static pane server

Job: serve the built pane from a local HTTPS origin, inject a token, and
answer the pane's Hub API calls with synthetic data. In our setup it was both
the static origin and the API origin, because the pane derives its Hub base
URL from `location.origin + "/api/v1"` and only reads the token from
`<meta name="stylistic-hub-token">`.

Inputs: port (3012), built pane directory, setup bundle directory, certificate
directory. Outputs: HTTPS origin, `access.log`, `api.log`, `logs/lab-*.log`.

Routes the pane actually asked for, in order:

1. `GET /taskpane.html`, CSS, JS, `/assets/*`, `/favicon.ico`.
2. On restoring the ledger: `GET /api/v1/inquiries/availability` (from
   `checkInquiryAccess`; the pane uses it to show/hide «Consultar» and to
   decide whether alternatives/progress/models are announced).
3. On settings open or progress needing instructions:
   `GET /api/v1/preferences` (not called in our normal results flow).
4. On accept/reject: `POST /api/v1/feedback` with
   `{"suggestionId":"...","action":"accept"|"reject"}`. Optional `comment`,
   `proposal` and `consulted` fields were absent in our run.
5. On «Consultar» send: `POST /api/v1/inquiries` with the first question
   `{"question":"...","card":{"id","type","category","context","anchor","justification","severity","suggestedText"},"surrounding":{"before","after"},"alternatives":true}`
   (plus `progressId`/`model` only if announced). Our reply was
   `{"threadId":"synthetic-thread-1","answer":"...","sources":[],"alternatives":{"title":"Alternativas sintéticas","options":[{"intent":"...","text":"..."}]},"elapsedMs":17}`.
6. Only if progress were announced: `GET/DELETE /api/v1/inquiries/progress/:id`.
   We announced `progress:false`, so these were not called.
7. `GET /api/v1/status` was not called during restore; answer it anyway
   (`{version:"1.7.0",analysis:{ready:true}}`). `POST /api/v1/feedback`
   returns 200 with `{ok:true}`; `/diagnostics/apply-failures` is also answered.
8. `GET /api/v1/preferences` → `{correctionInstructions:null, correctionInstructionsMaxLength:4000}`.

Important shapes verified against the pane's cleaners: availability needs
`available:true`; `progress:true|false`; `alternatives:true`; `proposalText:true`;
`models:[{id,name,provider}]` and `defaultModel` are optional; an alternative
needs non-blank `intent` and `text`; an inquiry reply needs non-empty
`threadId` and `answer`. The server accepted any `Authorization` header; the
synthetic token is not checked, but the meta tag must exist for the pane's own
token check.

Essential server shape:

```js
const https = require("node:https"), fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const ROOT = __dirname, PANE = path.join(ROOT, "pane"), LAB = path.join(ROOT, "lab"), LOGS = path.join(ROOT, "logs");
const CERTS = path.join(os.homedir(), ".office-addin-dev-certs");
const PORT = Number(process.env.LAB_PORT || 3012);
fs.mkdirSync(LOGS, { recursive: true });
const log = (name, line) => fs.appendFileSync(path.join(LOGS, name), `${new Date().toISOString()} ${line}\n`);

function json(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text), "Cache-Control": "no-store" });
  res.end(text);
}
function readBody(req) {
  return new Promise((resolve) => { let raw = ""; req.setEncoding("utf8"); req.on("data", (c) => (raw += c)); req.on("end", () => resolve(raw)); });
}
function safeJoin(base, relative) {
  const target = path.resolve(base, relative);
  return target.startsWith(path.resolve(base)) ? target : null;
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };

const server = https.createServer({
  key: fs.readFileSync(path.join(CERTS, "localhost.key")),
  cert: fs.readFileSync(path.join(CERTS, "localhost.crt"))
}, async (req, res) => {
  const url = new URL(req.url, `https://localhost:${PORT}`);
  const p = decodeURIComponent(url.pathname);
  log("access.log", `${req.method} ${p}${url.search}`);
  if (p === "/health") { res.writeHead(200); res.end("ok"); return; }
  if (p === "/lab-log" && req.method === "POST") {
    const action = (url.searchParams.get("action") || "run").replace(/[^a-z0-9-]/gi, "");
    fs.writeFileSync(path.join(LOGS, `lab-${action}.log`), await readBody(req), "utf8");
    res.writeHead(204); res.end(); return;
  }
  if (p === "/taskpane.html" || p === "/") {
    let html = fs.readFileSync(path.join(PANE, "taskpane.html"), "utf8");
    html = html.replace("<head>", '<head><meta name="stylistic-hub-token" content="<test-token>">');
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html); return;
  }
  if (p === "/setup.html" || p === "/setup.js" || p === "/setup.js.map") {
    const file = path.join(LAB, p.slice(1));
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(fs.readFileSync(file)); return;
  }
  if (p.startsWith("/api/v1/")) {
    const route = p.slice("/api/v1".length);
    const raw = req.method === "GET" || req.method === "DELETE" ? "" : await readBody(req);
    log("api.log", `${req.method} ${route} body=${raw.slice(0, 1200)}`);
    if (req.method === "GET" && route === "/status")
      return json(res, 200, { version: "1.7.0", analysis: { ready: true, model: { provider: "synthetic", id: "model", name: "Synthetic model" } } });
    if (req.method === "GET" && route === "/preferences")
      return json(res, 200, { correctionInstructions: null, correctionInstructionsMaxLength: 4000 });
    if (req.method === "PUT" && route === "/preferences")
      return json(res, 200, { correctionInstructions: null, correctionInstructionsMaxLength: 4000 });
    if (req.method === "GET" && route === "/inquiries/availability")
      return json(res, 200, { available: true, progress: false, alternatives: true, proposalText: true,
        models: [{ id: "synthetic/model", name: "Synthetic model", provider: "Synthetic" }], defaultModel: "synthetic/model" });
    if (req.method === "POST" && route === "/inquiries") {
      const body = JSON.parse(raw || "{}"), proposed = body.card?.suggestedText || "la propuesta";
      return json(res, 200, { threadId: body.threadId || "synthetic-thread-1", answer: "Respuesta sintética local. ".repeat(12).trim(),
        sources: [], alternatives: { title: "Alternativas sintéticas", options: [{ intent: "Mantener el sentido con un matiz más preciso", text: `${proposed} con matiz sintético` }] }, elapsedMs: 17 });
    }
    if (route.startsWith("/inquiries/progress/")) return req.method === "DELETE" ? (res.writeHead(204), res.end()) : json(res, 200, { steps: [] });
    if (route === "/feedback" || route === "/diagnostics/apply-failures") return json(res, 200, { ok: true });
    return json(res, 404, { code: "not_found", detail: "synthetic route" });
  }
  const file = safeJoin(PANE, p.replace(/^\/+/, "") || "taskpane.html");
  if (!file) { res.writeHead(403); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(fs.readFileSync(file));
});
server.listen(PORT, "127.0.0.1");
```

### 2.2 Lab add-in manifests

Both phases use the same lab id and the same manifest shape. Assert the id is
absent under `HKCU\Software\Microsoft\Office\16.0\WEF\Developer` before
writing it, and remove only that value in cleanup. `manifest-pane.xml` points at
`taskpane.html`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0" xmlns:ov="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="TaskPaneApp">
  <Id>9e9b0fbe-a432-48ec-b9b0-bb413072c236</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>Lab</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Stylistic local check"/>
  <Description DefaultValue="Synthetic real-Word check of the local worktree build."/>
  <Requirements>
    <Sets DefaultMinVersion="1.6">
      <Set Name="WordApi" MinVersion="1.6"/>
    </Sets>
  </Requirements>
  <IconUrl DefaultValue="https://localhost:3012/assets/icon-32.png"/>
  <HighResolutionIconUrl DefaultValue="https://localhost:3012/assets/icon-64.png"/>
  <SupportUrl DefaultValue="https://localhost:3012"/>
  <AppDomains>
    <AppDomain>https://localhost:3012</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Document"/>
  </Hosts>
  <DefaultSettings>
    <SourceLocation DefaultValue="https://localhost:3012/taskpane.html"/>
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Hosts>
      <Host xsi:type="Document">
        <DesktopFormFactor>
          <FunctionFile resid="Commands.Url"/>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <OfficeTab id="TabHome">
              <Group id="CommandsGroup">
                <Label resid="CommandsGroup.Label"/>
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16"/>
                  <bt:Image size="32" resid="Icon.32x32"/>
                  <bt:Image size="80" resid="Icon.80x80"/>
                </Icon>
                <Control xsi:type="Button" id="TaskpaneButton">
                  <Label resid="TaskpaneButton.Label"/>
                  <Supertip>
                    <Title resid="TaskpaneButton.Label"/>
                    <Description resid="TaskpaneButton.Tooltip"/>
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16x16"/>
                    <bt:Image size="32" resid="Icon.32x32"/>
                    <bt:Image size="80" resid="Icon.80x80"/>
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>ButtonId1</TaskpaneId>
                    <SourceLocation resid="Taskpane.Url"/>
                  </Action>
                </Control>
              </Group>
            </OfficeTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
    <Resources>
      <bt:Images>
        <bt:Image id="Icon.16x16" DefaultValue="https://localhost:3012/assets/icon-16.png"/>
        <bt:Image id="Icon.32x32" DefaultValue="https://localhost:3012/assets/icon-32.png"/>
        <bt:Image id="Icon.80x80" DefaultValue="https://localhost:3012/assets/icon-80.png"/>
      </bt:Images>
      <bt:Urls>
        <bt:Url id="Commands.Url" DefaultValue="https://localhost:3012/commands.html"/>
        <bt:Url id="Taskpane.Url" DefaultValue="https://localhost:3012/taskpane.html"/>
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="CommandsGroup.Label" DefaultValue="Stylistic local check"/>
        <bt:String id="TaskpaneButton.Label" DefaultValue="Stylistic local check"/>
      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="TaskpaneButton.Tooltip" DefaultValue="Open the local Stylistic task pane check"/>
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>
```

`manifest-setup.xml` is identical except `DisplayName`, `Description`, the
short/long strings, `DefaultSettings/SourceLocation`, and `Taskpane.Url` all
point at or describe `setup.html` instead of `taskpane.html`.

### 2.3 Synthetic data and setup probe

Job: create a Word document with real pending suggestion artifacts and a
ledger covering all filter states, using the production plugin code so the
restore path is exercised exactly as the pane does.

Fixture shape, verified in the pane:

| Category | Pending | Accepted | Rejected | Failed |
|---|---:|---:|---:|---:|
| Estilo | 6 | 1 | 1 | 2 |
| Puntuación | 6 | 1 | 1 | 2 |
| Léxico | 6 | 1 | 1 | 2 |
| Gramática | 6 | 1 | 1 | 2 |
| Tipografía | 8 | 1 | 1 | **0** |
| Ortografía | 6 | 1 | 1 | 2 |
| Categoría desconocida (unknown) | 1 | 0 | 0 | 0 |
| **Totals** | **39** | **6** | **6** | **10** |

61 entries total, ids `c0ffee0000000001` … `c0ffee000000003d`. Tipografía +
No aplicadas is the intentional empty-result combination (0 cards) and also
checks that filters with 0 are still shown. Unknown-category card is counted in
`Todas` (61) and in state counts, but no category chip claims it. Severity
cycles `high`, `medium`, `low`; verification saw `Severidad alta/media/baja`
on cards.

Setup probe inputs: the patched docx, Office.js/Word host, imports of
production `WordAdapter`, `applyAnalysisSuggestions`,
`ReviewLedgerRepository`, `WordCustomXmlReviewLedgerAdapter`,
`WordPendingSuggestionArtifactsAdapter`. Outputs: saved docx with 39 pending
wrappers (78 content controls: 39 operational wrappers + 39 inner controls)
and a ledger custom XML part containing 61 entries.

Setup page and build config essentials:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=Edge" />
  <title>Stylistic local check setup</title>
  <script type="text/javascript" src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script>
</head>
<body>
  <h1>Setup sintético</h1>
  <pre id="log"></pre>
</body>
</html>
```

```js
// webpack.setup.config.js (core)
const path = require("node:path");
const pluginDir = path.resolve(__dirname, "../../../../plugins/word");
const req = (id) => require(require.resolve(id, { paths: [pluginDir] }));
const HtmlWebpackPlugin = req("html-webpack-plugin");
const babelLoader = require.resolve("babel-loader", { paths: [pluginDir] });
const tsLoader = require.resolve("ts-loader", { paths: [pluginDir] });
const presetEnv = require.resolve("@babel/preset-env", { paths: [pluginDir] });
const presetTypescript = require.resolve("@babel/preset-typescript", { paths: [pluginDir] });
module.exports = async (_env, options) => ({
  mode: options.mode || "production",
  context: __dirname,
  entry: { setup: path.join(__dirname, "setup.ts") },
  output: { path: path.resolve(__dirname, "../lab"), filename: "setup.js", clean: true },
  resolve: { extensions: [".ts", ".tsx", ".js"], modules: [path.join(pluginDir, "node_modules"), "node_modules"] },
  resolveLoader: { modules: [path.join(pluginDir, "node_modules")] },
  module: { rules: [
    { test: /\.ts$/, exclude: /node_modules/, use: { loader: babelLoader, options: { presets: [[presetEnv, { targets: { esmodules: false } }], presetTypescript] } } },
    { test: /\.tsx$/, exclude: /node_modules/, use: { loader: tsLoader, options: { transpileOnly: true, configFile: path.join(pluginDir, "tsconfig.json"), compilerOptions: { jsx: "react", noEmit: false } } } }
  ] },
  plugins: [new HtmlWebpackPlugin({ filename: "setup.html", template: path.join(__dirname, "setup.html"), chunks: ["setup"] })],
  performance: { hints: false }
});
```

Essential setup steps:

```ts
// setup page core (dist not kept)
const specs = buildSpecs(); // 39 pending, 6 accepted, 6 rejected, 10 failed, 1 unknown
await checkEmptyDocument();
await Word.run(async ctx => {
  ctx.document.changeTrackingMode = Word.ChangeTrackingMode.off;
  for (const s of specs.filter(x => x.state === "pending"))
    ctx.document.body.insertParagraph(s.suggestion.context, "End");
  await ctx.sync();
});
const { snapshot, isSelection } = await word.getTextToAnalyze();
const applied = await applyAnalysisSuggestions(word, snapshot,
  specs.filter(s => s.state === "pending").map(s => s.suggestion));
if (applied.successCount !== 39) throw new Error("seed apply failed");
const repo = new ReviewLedgerRepository(
  new WordCustomXmlReviewLedgerAdapter(), new WordPendingSuggestionArtifactsAdapter());
await repo.recordAnalysis({
  analysisId: "synthetic-check", isSelection: false, recordedAt: new Date().toISOString(),
  suggestions: specs.map(s => s.suggestion),
  failures: failedSpecs.map((s, i) => ({ suggestion: s.suggestion,
    reason: i % 2 === 0 ? "not-found" : "command-error", message: "Fallo sintético de aplicación." })),
});
for (const s of specs.filter(x => x.state === "accepted"))
  await repo.recordResolution({ suggestionId: s.id, action: "accept", result: { status: "accepted" } });
for (const s of specs.filter(x => x.state === "rejected"))
  await repo.recordResolution({ suggestionId: s.id, action: "reject", result: { status: "rejected" } });
await saveDocument();
await fetch("/lab-log?action=seed", { method: "POST", body: logText });
```

Helpers around that core:

```ts
// buildSpecs(): counts table above, states pending -> accepted -> rejected -> failed,
// ids c0ffee0000000001 onward; then one pending unknown-category spec at index 61.
async function saveDocument() {
  await Word.run(async (ctx) => {
    ctx.document.save(); await ctx.sync();
    ctx.document.load("saved"); await ctx.sync();
    if (!ctx.document.saved) throw new Error("document not saved");
  });
}
async function upload(action, body) {
  await fetch(`/lab-log?action=${encodeURIComponent(action)}`, { method: "POST", body });
}
// Office.onReady -> seed() -> log("ACTION seed PASS") -> upload("seed", lines.join("\n"))
// On error: log("ACTION seed FAIL ..."), then upload the log.
```

Why pending marks are real and processed/failed entries are ledger-only: on
restore, `ReviewLedgerRepository.restore()` asks Word which pending wrappers
still exist. A pending entry without a real wrapper would be reconciled as
`resolved-outside-stylistic` and show as a failed/unobservable card, changing
counts. Accepted/rejected/apply-failed entries do not require marks. Pending
paragraph text:
`Frase sintética NN para la revisión editorial con palabraNN y cierre.`,
anchor `palabraNN`, proposal `palabra corregida NN`; pending ids 01–39 map to
the 39 paragraphs in the order generated.

### 2.4 Word driver pieces (safe launch, readiness, close)

Job: register a lab add-in manifest only for this run, launch a private Word
process, wait until its real pane is genuinely alive, expose its WebView2 over
CDP, and close only that process without touching the user's Word.

Inputs: doc path, lab id, manifest path, CDP port, logs directory. Outputs: an
owned Word PID and a CDP URL/page; cleanup restores the registry and stops the
process.

The helper scripts lived under `dist/real-host/word/lab-src/` (not kept). The
essential launch/readiness/close shape:

```powershell
# before launch: baseline + assert manifest id is absent
$baseline = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
if (Get-ItemProperty $regPath -Name $labId -ErrorAction SilentlyContinue) { throw "lab id already registered" }
$accessBefore = @(Get-Content $accessLog).Count
$apiBefore = @(Get-Content $apiLog).Count
Set-ItemProperty $regPath -Name $labId -Value $manifestPath
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$CdpPort --remote-allow-origins=*"
$proc = Start-Process $wordExe -ArgumentList '/x', "`"$doc`"" -PassThru
Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
$proc.Id | Set-Content $pidFile

# readiness: fresh taskpane request + fresh availability request + live CDP target
# (handle our own "WebView Stop On Load" via PostMessage WM_COMMAND IDOK)
$newAccess = @(Get-Content $accessLog | Select-Object -Skip $accessBefore)
$newApi = @(Get-Content $apiLog | Select-Object -Skip $apiBefore)
$loaded = @($newAccess | Where-Object { $_ -match 'GET /taskpane\.html' }).Count -gt 0
$apiCalled = @($newApi | Where-Object { $_ -match 'GET /inquiries/availability' }).Count -gt 0
$cdpReady = try { (Invoke-RestMethod "http://127.0.0.1:$CdpPort/json/version" -TimeoutSec 2).webSocketDebuggerUrl } catch { $false }
$ours = @((Invoke-RestMethod "http://127.0.0.1:$CdpPort/json/list") | Where-Object { $_.url -like 'https://localhost:3012/taskpane.html*' })
```

`stop-word.ps1` / `seed.ps1` close via:

```powershell
$d = [Runtime.InteropServices.Marshal]::BindToMoniker($docPath)
if ($d.FullName -eq $docPath) {
  $app = $d.Application; $d.Close(0)
  if ($app.Documents.Count -eq 0) { $app.Quit(0) }
}
# poll 25 s; force-stop ONLY the owned PID if still alive; retry removing run/~$*
```

Document truth helper (`verify-doc.ps1`):

```powershell
$d = [Runtime.InteropServices.Marshal]::BindToMoniker($docPath)
if ($d.FullName -ne $docPath) { throw "WRONG DOC $($d.FullName)" }
$text = $d.Content.Text
$tags = @()
foreach ($cc in $d.ContentControls) { $tags += [string]$cc.Tag }
# compare $text (accepted text vs original) and $tags (wrapper tag matches)
```

### 2.5 Playwright page helpers and assertions made from the real pane

Job: measure and drive the actual pane DOM over CDP without focus or global
input. Inputs: connected `page` filtered to the lab URL. Outputs: JSON
measurements and PNG screenshots under `dist/real-host/word/evidence/` and
`screens/`.

Useful page-level patterns (used in `check-layout.mjs` and `check-actions.mjs`):

- Select the lab page, not the first page:
  `context.pages().find(p => p.url().startsWith("https://localhost:3012/taskpane.html"))`.
- Record console/page errors for the whole interaction:
  CDP `Runtime.enable`, `Log.enable`; listen to `Runtime.exceptionThrown`,
  `Log.entryAdded`, `Runtime.consoleAPICalled` (error level), plus Playwright
  `page.on("pageerror")` and `page.on("console")`.
- One `measure()` `page.evaluate` returned document `scrollHeight/clientHeight/scrollTop`,
  `#app-body` and workflow geometry, results-panel `scrollHeight/clientHeight/scrollTop`,
  filter bar/trigger/selected row/panel/rail/arrows/fade/chip rects and computed
  fonts, section titles, card states/counts, empty message/button, footer and
  gear rects, and active element. The essential checks are just equality
  `document.scrollingElement.scrollHeight === innerHeight` and the gear
  `bottom` staying fixed during wheel/scroll attempts.
- Filter interaction: open panel by clicking `[data-testid="results-filters-trigger"]`;
  options are `[data-testid="results-filter-option-<group>-<value>"]` (for
  example `categories-estilo`, `states-accepted`, `categories-all`); counts are
  the two child spans (`label`, `count`) of each option button; close only via
  the trigger. The default chip is `[data-testid="results-filter-default"]`.
- Scroll checks: set `results-panel.scrollTop = scrollHeight`, move the mouse
  inside the list and call `page.mouse.wheel(0, 700)`; repeat over
  `footer[aria-label="Acciones secundarias"]`; call
  `window.scrollTo(0, 2000)` / set `document.scrollingElement.scrollTop`; assert
  document scroll stayed 0 and `scrollHeight == clientHeight`.
- Chip removal/focus: focus the chip and press Enter; check
  `document.activeElement.getAttribute("aria-label")` moved to next, then
  previous, then `results-filters-trigger`.
- Accept/reject: click
  `button[data-action="accept"][data-suggestion-id="..."]` (or `reject`), wait
  `page.waitForFunction` for `li[data-suggestion-id="..."]` to have
  `data-card-state="accepted"` / `"rejected"` (45 s timeout; it took well under
  a second here). Re-open the panel to read state counts after.
- Inquiry: click `button[data-action="inquire"][data-suggestion-id="..."]`, fill
  `[data-testid="inquiry-question"]`, click `[data-testid="inquiry-send"]`, wait
  for `[data-testid="inquiry-alternatives"]`, click
  `[data-testid="inquiry-differences-toggle"]`, wait for
  `[data-testid="inquiry-differences"]`. Scroll the inquiry `[role="log"]` to
  the bottom before taking the screenshot or checking the visible diff text.
- Screenshots: `page.screenshot({ path })` captures the actual WebView2
  viewport (320×789 here), no Word chrome.
- Narrow layout (because Word's splitter could not be resized; see §3):
  `const cdp = await context.newCDPSession(page); await cdp.send("Emulation.setDeviceMetricsOverride", { width: 280, height: innerHeight, deviceScaleFactor: 1, mobile: false });`
  measure/click, then `Emulation.clearDeviceMetricsOverride`. Also measured
  280×400 for the open-panel list-reachability check.
- Word document truth is checked through COM while our Word is still open with
  `BindToMoniker(docPath)` + `FullName` guard, reading `Content.Text` and
  `ContentControls` tags; `doc-verification` showed accepted text `palabra corregida 01`
  and no wrapper, rejected text still `palabra02` and no wrapper.

### 2.6 Pieces used during the check

| Piece | Job |
|---|---|
| `server.cjs` | HTTPS static pane/setup server + synthetic Hub API + request logs |
| `manifest-setup.xml`, `manifest-pane.xml` | temporary lab add-in manifests for the two phases |
| `lab-src/setup.ts`, `setup.html`, `webpack.setup.config.js` | build/run setup probe in Word |
| `lab-src/seed.ps1` | register setup manifest, patch empty doc, wait seed log, close Word, clean registry/locks |
| `lab-src/start-pane.ps1` | register pane manifest, launch owned Word with CDP env, wait fresh readiness, keep alive |
| `lab-src/stop-word.ps1` | close only owned Word PID via `BindToMoniker`, remove locks and lab manifest |
| `lab-src/check-layout.mjs` | read-only checks of filters, counts, bar sizes, rail, focus, scroll, 280/400 emulation |
| `lab-src/check-actions.mjs` | accept/reject with filter on + inquiry/differences checks |
| `lab-src/verify-doc.ps1` | read document text/controls through our own Word object |
| `lab-src/quick.mjs`, `retake-shots.mjs`, probes | debugging helpers and screenshot retakes |

## 3. What failed or misled me, and what worked instead

- **`Get-Process WINWORD`.MainWindowHandle was not the visible Word frame.**
  For our `/x` process it pointed at an `MSO_BORDEREFFECT_WINDOW_CLASS` helper
  with an empty title (a 322×18 window), while the real visible frame was an
  `OpusApp` with title `category-filters-check.docx - Word`. `MainWindowHandle`
  based screenshots/UI Automation would target the wrong window. Worked:
  enumerate top-level windows with `EnumWindows` by PID and pick the visible
  `OpusApp` with a non-empty title (recorded in docs faults table).
- **A synthetic drag clicked the wrong window once.** `WindowFromPoint` at a
  screen coordinate returned an overlapping terminal/other window; my
  `PostMessage` drag went there instead of Word. Fix: never use
  `WindowFromPoint` blindly; always verify owning PID. After that, even direct
  `PostMessage` mouse messages to our own Word/MsoCommandBar pane border did
  not resize the pane. Guess: Office uses real cursor/key state or capture, so
  synthetic messages are not equivalent to a user drag. We stopped trying.
- **One failed card disappeared during drag experiments.** After the first
  quick load showed 61 cards, a later run showed 60 and one failed card was
  gone. I did not prove which synthetic message caused it; a guess is that a
  stray click hit a discard control. Re-seeding the document restored 61
  cards, and all recorded checks below were run on the clean re-seed. Keep
  tests away from synthetic mouse posts and consider a read-only first pass.
- **Readiness was initially a false positive.** Because `access.log` already
  contained `GET /taskpane.html` from an earlier run and a stale/other target
  was visible on 41730, the first start-pane check reported ready while our new
  Word's pane was actually collapsed (`MsoDockRight` invisible, no WebView2
  process). Worked: record log line counts before launch and require fresh
  `GET /taskpane.html` **and** fresh `GET /inquiries/availability` **and** a
  live CDP target whose URL is the lab pane.
- **Installed add-in target appeared in CDP once.** One launch's target list
  contained both our `https://localhost:3012/taskpane.html` and the installed
  Hub's `https://localhost:41730/m/stylistic-word-addin/taskpane.html`. Never
  select `pages()[0]`; select by the lab URL. The installed Hub ports and
  files were never touched.
- **Server port and Node process shape under Volta.** `Start-Process node`
  produced a Volta wrapper PID plus a child `node.exe` PID; the listening
  socket belonged to the child. Stop by verifying command line/port, not only
  the PID returned by `Start-Process`.
- **`python3` was not available**, but the project uses `uv`; use
  `uv run python -I ...` / `uv run python -`.
- **Task-pane width cannot be changed via the document or Word window.**
  `word/webextensions/taskpanes.xml` had `width="350"`; changing it to `310`
  or `600` still produced a 320 px pane. Narrowing the outer Word window to
  its minimum (about 320 px) also kept the pane content at 320 px. Only a real
  splitter drag (forbidden global input) could test Word's true minimum; use
  CDP viewport emulation for 280/280×400 and report that limitation explicitly.
- **`SetForegroundWindow` + drag attempt resized/maximized our Word window**
  unexpectedly (we saw viewport height jump 533 → 789). Do not focus the host
  window; CDP page screenshots and `evaluate` work in the background, so no
  foreground activation is needed.
- **Screenshots can show the wrong scroll state.** The first `01` shot was
  taken after a previous list scroll left the list at the bottom, showing
  failed cards instead of the top. Fix: reset `results-panel.scrollTop = 0`
  (and `window.scrollTo(0,0)`) before screenshots; for inquiry differences,
  scroll the inquiry `[role="log"]` to the bottom after opening the
  differences, otherwise the diff text is clipped behind the composer.
- **Modal/load dialog handling is still needed for sideloaded dev panes**:
  `WebView Stop On Load` appears as our process's main window; accept it only
  on our PID with `PostMessage(WM_COMMAND, 1)`. No other dialogs appeared.
- **Selection/reconciliation trap:** if a fixture marks entries as pending
  without a real Word wrapper, `restore()` turns them into
  `resolved-outside-stylistic` cards, changing counts. Apply real marks for
  every pending entry (or keep such entries out of pending).

## 4. How the user's own windows, files and settings were kept safe, and proof

What we did:

- Captured baseline `WINWORD` PIDs before any launch. The user's Word was
  never focused, closed, resized, read, or automated; the user's document was
  never opened.
- Every Word launch used `/x` with our own unique synthetic docx under
  `dist/real-host/word/run/`; we never used `GetActiveObject` or a normal
  `Start-Process winword`.
- Every COM close resolved our document with
  `[Runtime.InteropServices.Marshal]::BindToMoniker($doc)` and checked
  `$d.FullName -eq $doc` before `Close(0)` / `Quit(0)`. Force-stop was only
  ever `Stop-Process -Id $ownedPid` for the PID started by us.
- Lab manifest id `9e9b0fbe-...` was asserted absent before registration and
  removed afterwards. Existing registry values were never changed. Installed Hub ports
  `41730–41732`, installed Hub files and the installed add-in registration
  were never touched. The local server listened only on `127.0.0.1:3012`; CDP
  only on `127.0.0.1:9417`.
- The pane's WebView2 CDP was attached only by selecting the
  `https://localhost:3012/taskpane.html` page URL. No global input, no
  `SendKeys`, no foreground activation on the user's Word.
- All temporary files were written under ignored `dist/real-host/word/`.
  Template hash before/after copying was equal.
- Cleanup ran after normal completion (scripts also have catch/finally
  cleanup), and final proof was saved in `evidence/cleanup-{word,server,final}.txt`:
  `server.cjs node processes: 0`; `WINWORD pids` held only the user's original
  baseline PID, unchanged; listeners on 3012/9417: 0; WEF Developer values only the
  original entries; lab manifest registered: False; lab `~$` locks: 0; run
  files: 0; scratch docx/backup deleted. The tracked working tree had only the
  docs faults-table change at the end of the run.

## 5. Common to every host vs only Word; proposed driver interface

Common to every host (should live in the shared library):

- One stand-in Hub server/factory, one fixture model, one test suite written
  against a Playwright `page`: synthetic suggestions/ledger, filters/counts,
  scroll invariants (`document.scrollingElement.scrollHeight == innerHeight`,
  gear/footer fixed), accept/reject state transitions, inquiry/alternatives/
  differences, console/error collection, screenshot/evidence writers.
- A fixture builder that can either seed restore-path data or answer the
  stand-in Hub; tests should not care which host supplies it.
- A lifecycle wrapper: `try { launch; run tests } finally { cleanup }`, with
  idempotent cleanup and a final leak proof.
- Stable selectors by `data-testid`/semantic roles; Spanish copy labels are
  content, not the selector contract.
- Common readiness contract for “a real host page is usable”, not a fixed
  sleep.

Only this Word host:

- Copying/patching the synthetic docx (`embed-lab-pane.py`), writing its
  content controls/ledger, and opening it with `WINWORD.EXE /x`.
- Registering/removing the temporary `WEF\Developer` manifest id, patching
  `webview2` launch env for CDP, and handling `WebView Stop On Load`.
- Waiting for Word-specific signals (`/taskpane.html` + availability + CDP
  target), finding the visible `OpusApp` window when needed, and closing via
  `BindToMoniker` + `Close(0)` / `Quit(0)`.
- Word task-pane width/splitter quirks (320 px default, width attribute
  ignored, no synthetic drag) and Word COM document verification.

Proposed interface (proposal only; I did not build the library or other hosts):

```ts
type SuggestionFixture = { /* shared Suggestion + ledger review state */ };

interface HostDriver {
  name: "word" | "obsidian" | /* other */;
  /** Build/prepare host-specific storage (docx, vault, etc.) under a temp root. */
  prepareFixture(fixture: Fixture): Promise<PreparedFixture>;
  /**
   * Open the host safely in its own process/window, point it at the lab
   * origin, and return a Playwright page plus a close function.
   */
  launch(input: { prepared: PreparedFixture; manifestUrl: string; cdpPort: number; env?: Record<string,string> }):
    Promise<{ page: Page; close(): Promise<void> }>;
  /** Idempotent: close owned process, remove registrations/locks, stop host servers. */
  cleanup(): Promise<void>;
}

// shared, host-independent
createStandInHub({ fixture, port }): Promise<{ url: string; close(): Promise<void>; log: RequestLog }>;
runCheckSuite(page: Page, { screenshots, evidence, viewport? }): Promise<Evidence>;
```

The library should create the Hub once per test run, give each host driver the
manifest/profile/origin it needs, and run the same tests against each host's
returned page. `cleanup()` must be called in `finally` and verified by the
suite, even when a test fails.

## 6. Slow/fragile things, what it cannot check, and what I would do first

Slow or fragile (observed or direct risks):

- Webpack production build of the real pane took ~42 s; setup probe ~8 s.
  Word `/x` launch + WebView2 load + readiness is the slowest per-run step;
  leave enough timeout (90 s pane, 180 s seed) and wait on signals, not fixed
  short sleeps. Closing Word and immediately reopening can hit the WebView2
  profile lock; wait a couple of seconds.
- The fixture is stateful: accept/reject mutates document/ledger, filters and
  scroll are UI state, and screenshots depend on scroll position. Re-seed per
  run or make each test reset state; do not rely on screenshot order.
- Synthetic `PostMessage`/`WindowFromPoint` experimentation is dangerous and
  misleading (wrong window, possible stray click, no pane resize). Keep the
  browser-driver layer to Playwright on the page; do not add synthetic mouse
  messages unless a host driver explicitly owns and targets its own HWND.
- WebView2 target selection can see legacy/installed add-in targets; URL
  filtering is mandatory. CDP port availability must be checked before
  launching (a prior unrelated process was already using 9333; 9417 worked).
- Node/Volta wrapper processes and PowerShell child processes can leave
  confusion about ownership; verify command line and listening port before
  stopping; keep PIDs written under the run directory.

What it cannot check (or I did not check):

- The true minimum pane width of Word's own splitter (no global input);
  narrow layout was verified only by CDP viewport emulation at 280 and
  280×400.
- The full Word window chrome/theme in screenshots: screenshots are WebView2
  page screenshots at the pane viewport, not Word-window `PrintWindow` images.
- Dark theme/Office account theme, high DPI/multi-monitor, screen-reader
  speech output (only DOM aria/focus), real screen reader listening.
- Real Hub/model behavior: streaming/progress/stop/retry/quota/network failure
  and real document comment-layout latency were not exercised; the stand-in
  Hub answered mutations/questions synchronously with synthetic data.
- Word 2016 VM, real user documents, multi-document/multi-window Word,
  “Descartar todas”/undo toast/closing-review flows, and installed-add-in
  coexistence were not tested.
- The inquiry alternative in this run was insertion-only, so only 2 hidden
  `srOnly` spans were present in the test diff (the fix’s expected four-span
  remove+add case was not synthesized). Both present spans were `1×1`
  absolute inside relative `inquiry-difference-text` and did not grow the
  document.

What I would do first when building the library:

1. Extract the stand-in Hub + fixture schema + Playwright test suite into
   shared code first; make the suite take one `page` and one fixture, with
   read-only layout tests separated from mutating accept/reject/inquiry tests.
2. Implement the Word driver as a narrow process wrapper around the proven
   sequence: build under a temp output, register an asserted-new lab id,
   launch `/x` with per-process CDP env, wait for all fresh readiness signals,
   attach by lab URL, close via `BindToMoniker` + `Close(0)`/`Quit(0)`, then
   verify baseline PIDs/registry/ports/locks.
3. Make fixture seeding explicit and repeatable (fresh docx/ledger per run;
   avoid relying on a prior pane session), and add a single read-only screenshot
   pass at the start before any interaction can mutate scroll/list state.
4. Add other host drivers behind `launch()` returning a `Page`; keep host
   quirks out of the shared tests. Add a real splitter/narrow test only with a
   host-approved input method.
