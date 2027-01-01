# Real-host check process — Obsidian plugin (category-filters, T3)

What this notes down is the process actually used on 2026-12-31/2027-01-01 to drive the
Obsidian plugin in a real Obsidian 1.14.4 window (branch `feature/category-filters`,
commit `401f19b`), with a local stand-in Hub. It is written for the person building an
in-house Playwright end-to-end library on top of it. The work files lived under
`dist/real-host/obsidian/` during the run; that folder is ignored by Git and is not
kept, so the essential scripts are included in this note. Anything not observed here
is marked as a guess.

## 1. Sequence from nothing to a usable page

1. Build only the Obsidian plugin from the worktree (`bun run build` in
   `plugins/obsidian`). It writes `plugins/obsidian/dist/{main.js,manifest.json,styles.css}`.
   No install, no git write.
2. Create the work directory under `dist/real-host/obsidian/` (ignored by Git):
   - `vault/` — synthetic vault with one synthetic note (`Nota sintética.md`),
     `.obsidian/community-plugins.json` = `["stylistic-obsidian"]`,
     `.obsidian/appearance.json` with `theme: "moonstone"`, and
     `.obsidian/plugins/stylistic-obsidian/` containing the three built files, a
     `data.json` with a test token that matches the stand-in Hub, and a `reviews.json`
     with 60 synthetic cards.
   - `.obsidian/workspace.json` — minimal saved layout with only the markdown leaf
     for the note, **no pane** and no right split. This matters: if a pane is restored
     on launch, the plugin can try to reach the Hub before the test can install its
     redirect.
   - `profile-vault/` — the Electron profile directory, with its own `obsidian.json`
     naming the synthetic vault (`vaults.<id>.path`, `ts`, `open: true`). No other
     vault is listed.
3. Start the stand-in Hub on `127.0.0.1:41733` in its own process. It must be on
   loopback and on a port other than 41730–41732 (the installed Hub).
4. Launch Obsidian detached from a Node helper so its real Windows PID is known and
   written to `logs/obsidian.pid`:

   ```js
   // launch-obsidian.mjs
   import { spawn } from 'node:child_process';
   import fs from 'node:fs';
   const exe = process.env.LOCALAPPDATA + '/Programs/Obsidian/Obsidian.exe';
   const profile = '<worktree>/dist/real-host/obsidian/profile-vault';
   const child = spawn(exe, [
     '--user-data-dir=' + profile,
     '--remote-debugging-port=9333',
     '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
     '--disable-background-networking'
   ], { detached: true, stdio: 'ignore', windowsHide: false });
   fs.writeFileSync('<worktree>/dist/real-host/obsidian/logs/obsidian.pid', String(child.pid));
   child.unref();
   ```

   No environment variables were set. `--host-resolver-rules` blocked external
   names only (the instance's update checks logged `net::ERR_NAME_NOT_RESOLVED`);
   `127.0.0.1` stayed reachable. The `--user-data-dir` flag was honoured: the profile
   folder received Chromium/Obsidian files (`obsidian.json`, `obsidian.log`,
   `Local State`, `Preferences`, `Network/`, `DIPS`, caches) and the user's
   `%APPDATA%/obsidian/obsidian.json` kept its content and modification time while
   we ran before the user opened their own Obsidian.
5. Readiness:
   - Poll `http://127.0.0.1:9333/json/list` until the page target appears; connect
     with `chromium.connectOverCDP('http://127.0.0.1:9333')` and select the page whose
     URL starts with `app://obsidian.md/index.html`.
   - On a fresh vault/profile, Obsidian shows its real dialog with button
     **"Trust author and enable plugins"**. Click it (Playwright role/name), then wait
     for `window.app.plugins.plugins['stylistic-obsidian']`.
   - Reload the plugin once under the console listener and with no pane open:
     detach any `stylistic-pane` leaves, `app.plugins.disablePlugin(...)`, await a
     tick, `app.plugins.enablePlugin(...)`, wait for the plugin again. Re-install
     the runtime Hub redirect **after** enabling (a new plugin instance loses it).
   - Make sure the synthetic note is the active markdown file; open it with
     `app.workspace.getLeaf(false).openFile(file)` if needed.
   - Click the ribbon icon `.side-dock-ribbon-action[aria-label="Revisar la nota con Stylistic"]`
     (or execute `stylistic-obsidian:open-pane`).
   - Wait for `iframe.stylistic-pane-frame`; find the frame with URL
     `about:srcdoc`; inside it wait for `li[data-suggestion-id]` count 60,
     `[data-action="inquire"]` count > 0 (proves the availability call answered) and
     at least one recorded Hub call. Total startup wait used here was about 8 s plus
     these conditions; fixed sleeps of ~0.4–0.5 s were used after theme/width changes.

## 2. Pieces worth keeping

### A. Runtime Hub redirect (no plugin file edits)

The plugin hardcodes `http://127.0.0.1:41732`; the installed Hub listens there and
must never be touched. The test-only override rewrites the request to the stand-in
port and uses renderer `fetch` (the stand-in sends CORS headers). It is installed on
the runtime plugin object, not in the bundle.

```js
await page.evaluate(() => {
  const plugin = window.app.plugins.plugins['stylistic-obsidian'];
  window.__hubCalls = [];
  plugin.request = async (request) => {
    const url = String(request.url).replace('http://127.0.0.1:41732', 'http://127.0.0.1:41733');
    window.__hubCalls.push({ method: request.method, url: request.url, rewrittenUrl: url, hasBody: request.body !== undefined });
    if (url === request.url) throw new Error('refusing unrewritten hub request');
    const response = await fetch(url, {
      method: request.method,
      headers: request.headers,
      ...(request.body !== undefined ? { body: request.body } : {})
    });
    return { status: response.status, body: await response.text() };
  };
});
```

Re-run the redirect after every plugin enable; a new plugin instance loses it.
The clean enable sequence used:

```js
await page.evaluate(async () => {
  const app = window.app;
  app.workspace.detachLeavesOfType('stylistic-pane');
  app.plugins.disablePlugin('stylistic-obsidian');
  await new Promise((r) => setTimeout(r, 0));
  app.plugins.enablePlugin('stylistic-obsidian');
});
await page.waitForFunction(() => !!window.app?.plugins?.plugins?.['stylistic-obsidian']);
// install the runtime Hub redirect again here
```

### B. Stand-in Hub (one server, synthetic routes)

Listens on `127.0.0.1:41733`, records every request to JSONL, answers CORS preflight
and sends `Access-Control-Allow-Origin` (echoed origin), headers
`authorization, content-type, accept`, methods `GET, POST, PUT, DELETE, OPTIONS`.
It verifies nothing about a real model; it answers synthetic data. Routes observed
from the plugin:

- `GET /hub-proof?module=stylistic-obsidian&nonce=<32..128 lowercase hex>` — no
  `Authorization`; answer `{ proof: hex(HMAC-SHA256(key=token, msg="hub-proof:"+nonce)) }`.
  Unknown module or malformed nonce: 401.
- `GET /api/v1/inquiries/availability` — `{ available: true, progress: false, alternatives: true, proposalText: true }`.
- `POST /api/v1/inquiries` — request is either `{ question, card, surrounding, alternatives: true }`
  (first turn) or `{ threadId, question, alternatives: true, ... }` (follow-up). Answer
  with `{ threadId, answer, sources, alternatives: { title, options: [{ intent, text }] }, activity, elapsedMs }`.
  The synthetic answer used a citation `[1]` and a source with `number: 1, title,
  url (https), kind: 'specialist'`; alternatives had a non-empty title and two options.
- `POST /api/v1/feedback` — `{ suggestionId, action, ... }`; 200 `{ ok: true }`.
- `GET/PUT /api/v1/preferences`; `POST /api/v1/diagnostics/apply-failures`;
  `GET /api/v1/status` (not called by the plugin in this run); 404 for anything else.

Order observed from the stand-in log (22 requests): first
`hub-proof` → `inquiries/availability`; on accept/reject each `hub-proof` →
`feedback`; on the first inquiry `hub-proof` → `inquiries`; each follow-up `hub-proof`
→ `inquiries`. The proof is fetched before every request with a body. No analysis or
model route was called.

```js
// standin-hub.mjs (core, runnable with the same test token as data.json)
import http from 'node:http';
import crypto from 'node:crypto';
const port = 41733;
const token = process.env.STANDIN_TOKEN || '<test-token>';
const server = http.createServer((req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': req.headers.origin || '*',
    'Access-Control-Allow-Headers': 'authorization, content-type, accept',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    Vary: 'Origin'
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  let raw = ''; req.on('data', c => raw += c);
  req.on('end', () => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const json = (status, body) => { res.writeHead(status, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.method === 'GET' && url.pathname === '/hub-proof') {
      const moduleId = url.searchParams.get('module');
      const nonce = url.searchParams.get('nonce') || '';
      if (moduleId !== 'stylistic-obsidian' || !/^[0-9a-f]{32,128}$/.test(nonce))
        return json(401, { title: 'Unauthorized', status: 401 });
      const proof = crypto.createHmac('sha256', Buffer.from(token)).update('hub-proof:' + nonce).digest('hex');
      return json(200, { proof });
    }
    if (req.method === 'GET' && url.pathname === '/api/v1/status')
      return json(200, { status: 'ok', version: '1.15.0', analysis: { ready: true } });
    if (req.method === 'GET' && url.pathname === '/api/v1/inquiries/availability')
      return json(200, { available: true, progress: false, alternatives: true, proposalText: true });
    if (req.method === 'POST' && url.pathname === '/api/v1/inquiries') {
      const body = raw ? JSON.parse(raw) : {};
      const base = body.card?.anchor || 'palabra';
      return json(200, {
        threadId: body.threadId || 'hilo-sintetico-1',
        answer: 'La sugerencia es adecuada. [1] Conviene revisar el contexto inmediato antes de aceptarla.',
        sources: [{ number: 1, title: 'Norma sintética', url: 'https://example.invalid/norma', kind: 'specialist' }],
        alternatives: { title: 'Otras formas de decirlo', options: [
          { intent: 'Más breve', text: base + ' breve' }, { intent: 'Más formal', text: base + ' formal' }
        ] },
        activity: [{ tool: 'read_card', query: 'Sugerencia sintética', outcome: 'ok', durationMs: 12 }],
        elapsedMs: 42
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/v1/feedback') return json(200, { ok: true });
    if (req.method === 'GET' && url.pathname === '/api/v1/preferences') return json(200, { correctionInstructions: null });
    if (req.method === 'PUT' && url.pathname === '/api/v1/preferences') return json(200, { correctionInstructions: null });
    if (req.method === 'POST' && url.pathname === '/api/v1/diagnostics/apply-failures') return json(200, { ok: true });
    json(404, { title: 'Not found' });
  });
});
server.listen(port, '127.0.0.1', () => console.log('stand-in on', port));
```

### C. Synthetic vault data

`setup-vault.mjs` generates a note with one unique line per pending card and a
`reviews.json` with `{ notes: { "Nota sintética.md": { documentId, cards } } }`.
Card shape used (matches `Card` in the plugin):

```js
{
  id: 'c0de000000000001',          // unique
  category: 'estilo',              // one of core known keys, or unknown e.g. 'coherencia'
  type: 'track-change',            // or 'comment-only'
  context: 'Párrafo 01: Texto de prueba con palabra01 dentro de la oración y ...', // unique in note for pending
  anchor: 'palabra01',             // exact substring of context
  proposed: 'palabra01corregida',  // omitted for comment-only / rejected etc.
  justification: 'Mejora de Estilo: ...',
  severity: 'high',                // high | medium | low
  status: 'pending',               // pending | accepted | rejected | not-applied
  // for not-applied: failure: { reason: 'not-found', message: '...', stage: 'context' }
  // original is computed by restoreReview for pending cards
}
```

Essential generator shape (`setup-vault.mjs`):

```js
// workDir = <worktree>/dist/real-host/obsidian (scratch, ignored)
const vault = path.join(workDir, 'vault');
const pluginDir = path.join(vault, '.obsidian/plugins/stylistic-obsidian');
// Copy plugins/obsidian/dist/{main.js,manifest.json,styles.css} into pluginDir.
// pluginDir/data.json = { token: '<test-token>' } (same token as the stand-in Hub).
const known = [
  { key: 'estilo', label: 'Estilo' }, { key: 'puntuacion', label: 'Puntuación' },
  { key: 'lexico', label: 'Léxico' }, { key: 'gramatica', label: 'Gramática' },
  { key: 'tipografia', label: 'Tipografía' }, { key: 'ortografia', label: 'Ortografía' }
];
const unknown = { key: 'coherencia', label: 'coherencia' };
const counts = {
  estilo: { pending: 5, accepted: 2, rejected: 2, failed: 2 },
  puntuacion: { pending: 4, accepted: 2, rejected: 0, failed: 1 },
  lexico: { pending: 4, accepted: 2, rejected: 2, failed: 2 },
  gramatica: { pending: 4, accepted: 2, rejected: 2, failed: 1 },
  tipografia: { pending: 3, accepted: 2, rejected: 2, failed: 0 },
  ortografia: { pending: 3, accepted: 2, rejected: 2, failed: 2 },
  coherencia: { pending: 1, accepted: 0, rejected: 2, failed: 4 }
};
let cardNo = 0, paragraphNo = 0;
const lines = [], cards = [];
for (const status of ['pending', 'accepted', 'rejected', 'failed']) {
  for (const cat of [...known, unknown]) {
    for (let j = 0; j < counts[cat.key][status]; j++) {
      cardNo += 1;
      const id = 'c0de' + String(cardNo).padStart(12, '0');
      const anchor = `palabra${String(cardNo).padStart(2, '0')}`;
      const isCommentOnly = status === 'pending' && cardNo % 11 === 0;
      const card = {
        id, category: cat.key, type: isCommentOnly ? 'comment-only' : 'track-change',
        context: `Contexto sintético ${cat.label} ${status} ${j + 1}`, anchor,
        justification: `Mejora de ${cat.label}: la propuesta es más precisa y se lee mejor.`,
        severity: ['high', 'medium', 'low'][(cardNo + j) % 3],
        status: status === 'failed' ? 'not-applied' : status
      };
      if (status === 'pending') {
        paragraphNo += 1;
        const line = `Párrafo ${String(paragraphNo).padStart(2, '0')}: Texto de prueba con ${anchor} dentro de la oración y suficiente contexto para ubicarla.`;
        lines.push(line); card.context = line;
        if (!isCommentOnly) card.proposed = `${anchor}corregida`;
      } else {
        if (status === 'failed') card.failure = { reason: 'not-found', message: 'Anchor no encontrado en el contexto', stage: 'context' };
        if (card.type === 'track-change') card.proposed = status === 'accepted' ? `${anchor}ok` : `${anchor}no`;
        card.original = anchor;
      }
      cards.push(card);
    }
  }
}
// Nota sintética.md = lines.join('\n') + '\n'
// reviews.json = { notes: { 'Nota sintética.md': { documentId: 'doc-sintetico-0001', cards } } }
// .obsidian/community-plugins.json = ['stylistic-obsidian']
// .obsidian/appearance.json = { theme: 'moonstone', baseFontSize: 16 }
// .obsidian/workspace.json = minimal split/tabs/leaf for the note; no pane restored.
// profile-vault/obsidian.json = { vaults: { '<vault-id>': { path: <vault path>, ts, open: true } } }
```

60 cards: pending 24, accepted 12, rejected 12, not-applied 12; categories: the six
known keys plus one unknown (`coherencia`); deliberate zero cells
(`puntuacion`/`rejected`, `tipografia`/`failed`, `coherencia`/`accepted`) to test
zero counts and the empty filter. Two pending cards are `comment-only`. The generator
also writes `.obsidian/workspace.json` minimal (markdown leaf only, no pane).

### D. Helpers that made the checks repeatable

- Theme and width in the real host:
  `app.changeTheme('moonstone'|'obsidian')` (wait for `body.theme-dark`/`theme-light`)
  and `app.workspace.rightSplit.setSize(280|320|480)` (wait for frame `innerWidth`).
- Frame access: `page.frames().find(f => f !== page.mainFrame() && f.url() === 'about:srcdoc')`.
- Filter driving by real clicks: trigger `[data-testid="results-filters-trigger"]`,
  options `[data-testid="results-filter-option-..."]`, clear
  `[data-testid="results-filters-clear"]`; closed chips are
  `[data-testid="results-filter-selected-row"] button[data-filter-group]` (the row also
  contains arrow buttons, so do not use plain `button`).
- Assertions/meters: bar height via `[data-testid="results-summary-chips"]` rect;
  document vs viewport via `document.documentElement.scrollHeight/clientHeight`;
  list via `[data-testid="results-panel"]` scrollHeight/clientHeight/scrollTop;
  wheel with `page.mouse.wheel` at coordinates offset by the iframe bounding box;
  keyboard with `page.keyboard.press('Tab')` after focusing the trigger/chip.
- Obsidian autosave wait: after clicking **Aceptar**, read the markdown leaf editor
  immediately (`app.workspace.getLeavesOfType('markdown')[0].view.editor.getValue()`),
  and poll the vault note on disk until the expected text appears (observed ~2.1 s
  in this run). Do not treat a disk read at 500 ms as failure.
- Style comparison: load the artboard HTML in headless Edge with the same Playwright
  and compare computed styles of matching elements (`.filter-trigger`, `.chip`,
  `.filters-two-rows`, `.filter-panel`, `.filter-btn-small`) to the pane's
  `[data-testid=...]` nodes at 280/320/480. Move the mouse to `(4,4)` and wait
  ~280 ms before reading styles; Fluent buttons transition colors and hover states
  otherwise make the trigger colors differ from the artboard.
- Inquiry check: click `[data-action="inquire"]`, fill
  `[data-testid="inquiry-question"]`, click `[data-testid="inquiry-send"]`, wait for
  `[data-testid="inquiry-answer"]` count to increase, repeat for 8 turns, then click
  the last `[data-testid="inquiry-differences-toggle"]` and read document scroll
  height; wheel at the end of `[role="log"]`.

## 3. What failed or misled me

- `window.require('obsidian')` in page evaluation threw `Cannot find module 'obsidian'`
  (renderer `window.require` is Electron's loader, not Obsidian's plugin loader).
  The plugin's own `require('obsidian')` works inside its bundle, but the test cannot
  reach `requestUrl` that way. Fetch with a CORS-enabled stand-in worked instead.
- Opening the pane before the redirect is installed risks hitting the installed Hub.
  Restoring a pane in `workspace.json` would do exactly that on launch. Keep the
  saved workspace pane-less, install the redirect before opening the pane, and
  re-install after any plugin disable/enable (the new plugin instance starts with the
  original `request`).
- On one launch the pane restored cards but did not appear to call availability
  until the plugin was disabled and enabled. The clean enable + install redirect +
  open pane sequence consistently produced the availability call and the **Consultar**
  buttons (24); the earlier cause was not fully root-caused. Treat a fresh plugin
  enable as part of the harness setup.
- A 500 ms disk read after **Aceptar** showed the old text, although the card became
  accepted; the vault file was written about 2.1 s later. The editor already held the
  replacement immediately. Read the markdown leaf, not `workspace.activeLeaf`
  (after clicking inside the iframe the active leaf can be the sidebar/pane, whose
  `view.editor` is undefined), and poll disk for the final write.
- Style comparisons initially showed wrong trigger border/color (`rgb(168,206,245)`
  vs artboard `rgb(180,214,250)`, etc.). The trigger was still mid-transition/hover
  after closing the panel by clicking it. Parking the mouse and waiting fixed it; all
  30 compared style checks then matched the artboard. The artboard's global
  `* { box-sizing: border-box }` also makes top rows differ in `boxSizing` only; that
  is not an Obsidian style leak. The frame isolates Obsidian's CSS from the shared
  pane; computed font/padding/colors matched the artboard in light and used dark
  Fluent tokens in dark.
- `document.querySelectorAll` over "buttons in the selected row" matched rail arrows
  as empty chips; select `button[data-filter-group]`.
- Measuring group spacing from the label `<h3>` gave ~90 px (it included the chip
  cloud); use the group container children of the panel. Real values were 12 px
  button-to-Categoría, 12 px between groups, 8 px closed gap, matching the artboard.
- After wheel tests the list stayed at max scroll, so later screenshots started
  mid-list; reset `[data-testid="results-panel"].scrollTop = 0` before captures.
- `Browser.getWindowForTarget` was not available on the page CDP session in this
  Electron; to test a ~400 px high pane, resized only our own Obsidian window with
  Win32 `SetWindowPos` (`SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE`) from a helper
  and restored it. It gave a frame `innerHeight` of exactly 400.
- A run can coincide with the user starting their own Obsidian: on one launch the
  user's processes had the default `--user-data-dir` (`%APPDATA%/obsidian`) and
  changed `%APPDATA%/obsidian/obsidian.json`; our processes always had our profile
  path in their command line. Only our tracked PID tree was killed; the user's
  process was left alone. Do not treat a later `%APPDATA%` mtime change as yours.
- Dark-theme scrollbar finding (not fixed): the suggestion list's native scrollbar
  has a white track in dark. Obsidian's `app.css` has `.theme-dark { color-scheme: dark; ... }`
  on the outer document and `iframe { color-scheme: normal; }`; the frame's
  `FRAME_PAGE` (`plugins/obsidian/src/pane/pane.constants.ts`) declares no
  `color-scheme`, and `pane.ts` only sets `body.style.backgroundColor`. Computed
  `color-scheme` in the frame is `normal` (`html`, `body`, results panel), while
  the outer body is `dark`; Obsidian's scrollbar rules are scoped to outer
  `body.styled-scrollbars` and do not cross the srcdoc frame. The list root
  (`ResultsPanel.styles.ts`) has `overflowY: auto` and no scrollbar color rule.
  The beta.5 commit `6a98631` has the same frame template, background-only theme
  handling and list overflow rule (no `color-scheme` anywhere in the plugin), so
  the cause is the same; `git diff 6a98631 401f19b -- plugins/obsidian/src/pane plugins/obsidian/styles.css`
  is empty.

## 4. Safety and cleanup

- All temporary files, vault, profiles, screenshots, results, logs and scripts were
  under `dist/real-host/obsidian/` (plus the authorized `plugins/obsidian/dist`
  build output). No writes to user vaults, notes, settings, plugins, `%APPDATA%/obsidian`
  or the installed Hub files. The user's standalone vault list was only stat'ed for
  the profile-honoured check, never written.
- No network beyond localhost: external host resolution was mapped to not-found;
  Obsidian's update checks failed with `ERR_NAME_NOT_RESOLVED`; every HTTP request
  seen in the page listener went to `127.0.0.1:41733` (22 requests), none to 41730–41732.
  The installed Hub was never touched; the plugin's real `41732` URL was rewritten
  only in the test page's runtime object.
- No model calls and no analysis: the stand-in answered only `/hub-proof`,
  `/inquiries/availability`, `/inquiries` (8 synthetic turns) and `/feedback`
  (2 accept/reject actions). No `/analyses`, no provider, no Exa.
- Process safety: a single tracked PID file (`logs/obsidian.pid`), launched detached
  with a unique profile; cleanup kills only that PID tree (`taskkill /PID <ours> /T /F`),
  stops the stand-in Node process, and verifies no listener remains on 9333 or 41733.
  The user's Obsidian processes (default profile) are identified by command line and
  left untouched; after cleanup the only Obsidian left is the user's.
- During the run the scripts, synthetic vault, measurements, logs and screenshots
  lived under `dist/real-host/obsidian/`; that folder is ignored by Git and is not
  kept. The essential scripts are in this note. The scratch Obsidian profiles
  (`profile/`, `profile-vault/`) were disposable. The final cleanup policy should
  remove the scratch profile directory while keeping scripts and the synthetic vault.

## 5. Common and host-specific (driver proposal)

Common to every host (Word task pane, Word legacy, Obsidian; any future host):

- One stand-in Hub server and the same synthetic response fixtures (availability,
  inquiries/alternatives, feedback, proof) so the suite can be written once against
  the shared pane's DOM contract (`data-testid`, roles, aria attributes).
- A host-neutral session shape and cleanup wrapper, e.g.:

  ```ts
  type HostSession = {
    page: Page;                         // Playwright page for the host window
    frame: () => Promise<Frame>;        // frame/page where the shared pane lives
    setTheme(t: 'light' | 'dark'): Promise<void>;
    setPaneWidth(px: number): Promise<void>;
    setPaneHeight(px: number): Promise<void>; // if the host supports it
    evidence(): Promise<HostEvidence>;  // console, pageerror, requests, hub calls
    close(): Promise<void>;
  };
  type HostDriver = (options: {
    workDir: string; pluginPath: string; standInHubUrl: string; profileDir?: string;
  }) => Promise<HostSession>;
  ```

  Tests would call `const host = await driver(...)`, `await host.setTheme(...)`,
  `await host.setPaneWidth(320)`, then assert only through the shared DOM contract;
  `finally { await host.close(); await hub.close(); }` always runs.
- Shared assertions: filter bar geometry/document height, counts semantics,
  keyboard/focus, accept/reject/save wait, inquiry growth, console cleanliness,
  computed-style comparison against the canonical artboard.

Obsidian-only behind the driver: Electron launch flags and `--user-data-dir`,
trust dialog click, `app.changeTheme`, `app.workspace.rightSplit.setSize`,
runtime `plugin.request` rewrite, minimal workspace, iframe/`about:srcdoc` frame lookup,
Obsidian autosave polling and markdown-leaf editor read, Win32 window resize for
400 px height, and the frame `color-scheme` finding. Word/legacy will have their own
launch/host items (Office.js/Trident or WebView), not these.

## 6. Slow or fragile points, what it cannot check, what to do first

- Slow: the full 6-combination loop (280/320/480 × light/dark) with real clicks,
  wait helpers and screenshots took roughly 2–3 minutes; the autosave wait after
  accept is ~2 s; avoid fixed long sleeps where a condition is available.
- Repetition cost in this check: 3 complete full-suite runs were made, plus 1 early
  aborted run. Full run 1 was the first end-to-end pass to
  see whether all seven checks worked on the real host; it exposed the disk-read
  timing, hover/transition style artifacts and the missing inquiry coverage at all
  widths/themes. Full run 2 verified the harness fixes
  (mouse parking, editor/disk wait, inquiry across all 6 combinations, pristine
  screenshot order, clean stand-in slice). Full run 3
  verified the last harness fixes (reset list scroll before screenshots, corrected
  artboard spacing reference) and produced the final results and
  screenshots. The early aborted run was a readiness bug
  (pane opened without the availability call until the clean plugin enable). Each
  complete run reopened the same fresh synthetic vault/profile, which is why the
  same checks ran over and over. The library should avoid this by launching one
  Obsidian window/profile and reusing it: expose `runCheck(name)` (or test grep) so a
  single check can be rerun, and expose `resetState({filters: [], review: fixture,
  theme: 'light', width: 320})` that reloads the synthetic vault/reviews, resets the
  plugin's UI store (or disables/enables the plugin and reinstalls the redirect
  without closing the window) and restores focus/scroll without restarting the app.
  Snapshots and screenshots should be taken only when requested, not on every run.
- Fragile: fixed synthetic counts/labels in assertions; selectors that depend on
  `data-testid`/aria labels; opening a restored pane; forgetting to re-install the
  redirect after plugin reload; reading disk before Obsidian's debounce; measuring
  styles during Fluent transitions or with mouse hover; screenshot scroll position;
  user's Obsidian/profile collisions; stand-in token in `data.json` must match the
  HMAC token used by the stand-in.
- Cannot check this way: real Hub/model responses or real analyses (explicitly out
  of scope), provider errors/streaming, real user vaults/settings, Word hosts, other
  Obsidian versions/platforms, OS-native scrollbar rendering beyond this Windows
  Electron window, or multi-note/real long inquiry threads from a real Hub. The 390 px
  Edge artboard case from T3 was not run in the real host (280/320/480 were).
  `prefers-color-scheme: dark` is false here; Obsidian's dark is class-based
  (`theme-dark`) and the frame does not follow it for native scrollbars.
- First things to build: (1) the launch/attach + cleanup wrapper that never kills
  other Obsidian PIDs and always stops the stand-in; (2) the stand-in Hub with the
  four observed routes and shared fixtures; (3) the real-host driver interface above
  with `setTheme`/`setPaneWidth`/`frame`/`evidence`; (4) shared tests moved off this
  script's one-off snapshot helpers, starting with the closed-bar heights, filter
  counts, wheel/document-height and inquiry «Diferencias» checks; (5) a cleanup
  policy that removes the scratch profile directory while keeping scripts/vault.
