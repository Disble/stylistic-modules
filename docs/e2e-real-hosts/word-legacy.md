# Real-window checks for the old Word pane (mshtml / Trident)

Process notes for whoever builds the in-house end-to-end library after beta.6. This records what was actually run and observed for `plugins/word-legacy`, not the design of the future library.

## 0. Why Playwright cannot drive this host

Playwright drives Chromium/WebKit/Firefox through their own browser automation protocols. It cannot attach to Microsoft Word's legacy embedded `mshtml` task pane, and it has no Trident/IE backend. In this check the real pane ran inside a `System.Windows.Forms.WebBrowser` ActiveX control hosted by PowerShell; there was no browser server, no CDP endpoint and no Playwright connection.

What has to stand in for Playwright here:

- a **native Windows host process** that owns the window (for legacy Word: PowerShell/WinForms `WebBrowser`; for real Word: a Word automation driver opening a copy and its task pane),
- a **page facade** with the small set of methods the tests need, implemented for this host through `WebBrowser.Document.InvokeScript(...)` and a JavaScript bridge, and through `PrintWindow` for screenshots,
- the same facade can be backed by a real Playwright `Page` for Edge/Chromium hosts, so the tests are written once against the facade.

For this host the substitution is not Playwright with a flag; it is a custom host driver plus bridge.

---

## 1. The sequence that worked

### Build and load

1. Build the plugin output from `plugins/word-legacy`:
   `bun run build:module`
   This writes `dist/taskpane.js` (checked as ES5), `dist/taskpane.css`, `dist/taskpane-dark.css` and `dist/manifest.xml`.
2. Copy `taskpane.js`, `taskpane.css`, `taskpane-dark.css` beside the test pages. The pages load them by relative URL.
3. Create two HTML pages, light and dark. No web server, no ports, no environment variables, no network. URLs used were local files:
   - `file:///<workdir>/pane-light.html`
   - `file:///<workdir>/pane-dark.html?dark=1`
4. Page requirements:
   - `<!DOCTYPE html>` and `<meta http-equiv="X-UA-Compatible" content="IE=edge">` in the head. With this meta the WebBrowser control already reported `document.documentMode === 11`; no registry override was needed.
   - `<link id="theme-css" rel="stylesheet" href="taskpane.css">` (dark page: `taskpane-dark.css`) because the pane itself swaps this link when the Office theme is dark.
   - A `<div id="app"></div>`.
   - The error collector installed before the bundle.
   - `harness.js` first, then `taskpane.js`, then `startStubPane()` which calls `Office.initialize()` (the real bundle assigns `Office.initialize`, Office.js would normally call it).

### Exact host launch

```text
powershell.exe -NoProfile -ExecutionPolicy Bypass -File <workdir>/run-trident.ps1 -Theme light -Width 320 -Height 700
```

Host details that mattered:

- `FormBorderStyle = None`, `StartPosition = Manual`, `Location = (-3200, -3200)`, `ShowInTaskbar = false`, `ClientSize = Width x Height`.
- A `Form` subclass with `ShowWithoutActivation => true`, so showing the form does not activate it.
- `WebBrowser`: `Dock = Fill`, `ScriptErrorsSuppressed = true`, `IsWebBrowserContextMenuEnabled = false`, `AllowWebBrowserDrop = false`.
- `$form.Show()`, then `$wb.Navigate($url)`.
- Add-Type of `System.Windows.Forms` and `System.Drawing`.
- Used `System.Windows.Forms.Application.DoEvents()` in short sleep loops to pump the WinForms/IE message loop. PowerShell has no built-in event loop wait here.

### Engine confirmation

Before any check, the page returned:

```json
{
  "documentMode": 11,
  "userAgent": "Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 10.0; Win64; x64; Trident/7.0; ...)"
}
```

The `MSIE 7.0` token is the usual legacy compatibility UA token; the engine was confirmed by `document.documentMode === 11` and `Trident/7.0`. If mshtml had fallen back to IE7, the documented recovery was to set `HKCU\Software\Microsoft\Internet Explorer\Main\FeatureControl\FEATURE_BROWSER_EMULATION\<own-host-exe>` to DWORD `11001`, verify, and remove that value in cleanup; existing values were never touched. That recovery was not needed and no registry value was set.

### Waits and readiness signals that worked

- `DoEvents()` pump with 15 ms sleeps.
- Readiness loop up to 30 seconds: `$wb.ReadyState -eq Complete` and `$wb.Document -ne $null`, then JavaScript `h_ready()` returning `true` (meaning `.filters` and `.results-scroll` exist and `document.readyState === 'complete'`). After that a 150 ms pump.
- Screenshot: 350 ms pump, then `PrintWindow($wb.Handle, $hdc, 0)` into a `Bitmap` of the control size. `PrintWindow` flag `0` worked repeatedly; flag `2` returned blank.
- Resize: set `$form.ClientSize`, `$form.Refresh()`, 150 ms pump, dispatch a real `resize` event through a `document.createEvent('HTMLEvents')` shim (not `new Event`, unsupported in IE11), 120 ms pump.
- Async card resolution: after clicking accept/reject, poll `h_resolveState()` every 50 ms for up to 8 seconds with `DoEvents()`, waiting for `confirming === false` and the card id in `acceptedIds` / `rejectedIds`.
- Most UI actions (`click()` on filter chips, open/close panel, focus) re-render synchronously; their metrics can be read immediately after the call.
- Full four-run loop used the same script three more times:
  - light 320x700
  - light 280x400
  - dark 320x700 (`pane-dark.html?dark=1`, CSS `taskpane-dark.css`, `Office.context.officeTheme.bodyBackgroundColor = '#1f1f1f'`)
  - dark 280x400

No ports were opened and no environment variables were set. The page used `file://` and the fake `XMLHttpRequest` inside the page.

---

## 2. Pieces worth keeping

### 2.1 Page skeleton: `pane-light.html` / `pane-dark.html`

**Job:** load the built pane with the right CSS, collect errors, then start the stub host and the bundle.

**Inputs:** relative `taskpane.js` and CSS files, query `?dark=1` for dark theme (light page has no query).
**Outputs:** `#app` containing the real pane, `window.__errors` list.

```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Legacy Trident check</title>
  <link id="theme-css" rel="stylesheet" href="taskpane.css">
  <!-- dark page: href="taskpane-dark.css" -->
  <script>
    window.__errors = window.__errors || [];
    window.onerror = function (message, source, line, column) {
      window.__errors.push(String(message) + ' @' + String(source) + ':' + line + ':' + column);
      var app = document.getElementById('app') || document.body || document.documentElement;
      var note = document.createElement('p');
      note.className = 'load-error';
      note.appendChild(document.createTextNode(
        'Stylistic no pudo iniciarse: ' + message + ' (' +
        String(source).split('/').pop() + ':' + line + ')'
      ));
      app.appendChild(note);
      return false;
    };
  </script>
</head>
<body>
  <div id="app"></div>
  <script src="harness.js" charset="utf-8"></script>
  <script src="taskpane.js" charset="utf-8"></script>
  <script>startStubPane();</script>
</body>
</html>
```

Optional for real Hub testing: add
`<meta name="stylistic-hub-token" content="<test-token>">`
in the head. It was intentionally omitted in this restore-only run, which is why no HTTP requests were observed. With a token, add the fake routes below.

### 2.2 Synthetic review data

**Job:** give the real results screen 60 deterministic cards: all six known categories, one unknown category, pending, accepted, rejected and not applied; plus zero counts when filtered.

**Inputs:** none.
**Outputs:** `entries` array written into the stub document settings under `stylistic.review-ledger.v1`; pending card tags used to build fake Word content controls.

Data actually used:

| Category | pending | accepted | rejected | failed |
|---|---:|---:|---:|---:|
| Estilo | 3 | 2 | 2 | 2 |
| Puntuación | 3 | 0 | 3 | 3 |
| Léxico | 3 | 2 | 2 | 2 |
| Gramática | 3 | 2 | 2 | 2 |
| Tipografía | 5 | 4 | 0 | 0 |
| Ortografía | 3 | 2 | 2 | 2 |
| Cohesión (unknown) | 2 | 1 | 1 | 2 |

Totals observed in the pane: 60 cards, `Por revisar 22`, `Revisadas 25`, `No aplicadas 13`; state counts `Aceptadas 13`, `Rechazadas 12`, `No aplicadas 13`. Under `Rechazadas + No aplicadas`, `Tipografía` counts 0; under `Aceptadas`, `Puntuación` counts 0.

```js
var KNOWN = ['Estilo', 'Puntuaci\u00f3n', 'L\u00e9xico', 'Gram\u00e1tica', 'Tipograf\u00eda', 'Ortograf\u00eda'];
var UNKNOWN = 'Cohesi\u00f3n';
var PLAN = [
  { category: 'Estilo', pending: 3, accepted: 2, rejected: 2, failed: 2 },
  { category: 'Puntuaci\u00f3n', pending: 3, accepted: 0, rejected: 3, failed: 3 },
  { category: 'L\u00e9xico', pending: 3, accepted: 2, rejected: 2, failed: 2 },
  { category: 'Gram\u00e1tica', pending: 3, accepted: 2, rejected: 2, failed: 2 },
  { category: 'Tipograf\u00eda', pending: 5, accepted: 4, rejected: 0, failed: 0 },
  { category: 'Ortograf\u00eda', pending: 3, accepted: 2, rejected: 2, failed: 2 },
  { category: UNKNOWN, pending: 2, accepted: 1, rejected: 1, failed: 2 }
];
var SEVERITIES = ['high', 'medium', 'low'];
var entries = [];
var pendingTags = [];
var nextNumber = 1;

function pad(n) { return n < 10 ? '0' + n : String(n); }
function tagOf(id) { return 'stylistic:track-change:' + id; }

function pushCard(category, status, n) {
  var id = 'syn' + pad(n);
  var suggestion = {
    id: id,
    context: 'Contexto sint\u00e9tico ' + pad(n),
    anchor: 'palabra' + pad(n),
    suggestedText: 'correcci\u00f3n' + pad(n),
    justification: 'Sugerencia sint\u00e9tica ' + pad(n) + ' para la comprobaci\u00f3n en Trident.',
    category: category,
    severity: SEVERITIES[n % 3],
    type: 'track-change'
  };
  var review;
  if (status === 'pending') review = { kind: 'pending' };
  else if (status === 'accepted') review = { kind: 'resolved', action: 'accept' };
  else if (status === 'rejected') review = { kind: 'resolved', action: 'reject' };
  else review = { kind: 'apply-failed', reason: 'not-found', message: 'No se encontr\u00f3 el contexto en el p\u00e1rrafo.' };

  entries.push({
    analysisId: 'run-1',
    recordedAt: '2026-01-01T00:00:00.000Z',
    isSelection: false,
    suggestion: suggestion,
    review: review,
    target: { paragraph: n, text: suggestion.anchor, occurrence: 0, occurrences: 1 }
  });
  if (status === 'pending') pendingTags.push(tagOf(id));
}

for (var p = 0; p < PLAN.length; p++) {
  var row = PLAN[p];
  var statuses = [];
  var s;
  for (s = 0; s < row.pending; s++) statuses.push('pending');
  for (s = 0; s < row.accepted; s++) statuses.push('accepted');
  for (s = 0; s < row.rejected; s++) statuses.push('rejected');
  for (s = 0; s < row.failed; s++) statuses.push('failed');
  for (s = 0; s < statuses.length; s++) pushCard(row.category, statuses[s], nextNumber++);
}
var ledger = { schemaVersion: 1, entries: entries };
```

### 2.3 Stub host: Office, Word and DOM settings

**Job:** make the real built bundle believe it is running in Word with an existing review, without Word/Office.js.
**Inputs:** synthetic ledger and pending tags.
**Outputs:** `Office.initialize` callable, document settings ledger, `Word.run` answering content-control reads and accept/reject operations, and a way to trigger a pane redraw with a selection change.

What the pane actually did on restore:

- `Office.context.document.settings.get('stylistic.review-ledger.v1')` returned the ledger JSON.
- `Word.run` was used by `listControlTags()` to get the pending card control tags. Pending entries whose tags were present stayed pending; accepted/rejected/failed entries came from ledger review kinds.
- For accept/reject, `resolveChange` called `Word.run`, looked up the control by tag, requested `control.getOoxml()` (a minimal flat-OPC package with one paragraph, an `sdt` carrying the tag and an `w:ins` insertion), inserted the resolved package and deleted the control. The harness tracked deleted tags; observed `syn01` and `syn02` after one accept and one reject.
- `Office.context.officeTheme.bodyBackgroundColor` selected light (`#ffffff`) or dark (`#1f1f1f`); the pane swaps `#theme-css` to the dark stylesheet.
- `Office.context.document.getSelectedDataAsync` read `window.__selectedText`; `addHandlerAsync` was called once at mount and stored the read function so the harness could trigger a full redraw later.

```js
var settingsStore = {
  'stylistic.review-ledger.v1': JSON.stringify({ schemaVersion: 1, entries: entries })
};

function packageFor(tag) {
  return '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">' +
    '<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:sdt>' +
    '<w:sdtPr><w:tag w:val="' + tag + '"/></w:sdtPr><w:sdtContent>' +
    '<w:r><w:t>palabra</w:t></w:r>' +
    '<w:ins w:id="1" w:author="Stylistic" w:date="2026-01-01T00:00:00Z"><w:r><w:t>correcci\u00f3n</w:t></w:r></w:ins>' +
    '</w:sdtContent></w:sdt></w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>';
}

var controlItems = pendingTags.map(function (tag) {
  return {
    tag: tag,
    getOoxml: function () { return { value: packageFor(tag) }; },
    insertOoxml: function () {},
    delete: function () {
      window.__deletedTags[tag] = true;
      for (var i = 0; i < controlItems.length; i++) {
        if (controlItems[i].tag === tag) { controlItems.splice(i, 1); break; }
      }
    }
  };
});

window.Word = {
  run: function (fn) {
    return Promise.resolve().then(function () {
      var context = {
        document: { contentControls: { items: controlItems } },
        load: function () {},
        sync: function () { return Promise.resolve(); }
      };
      return fn(context);
    });
  }
};

window.__selectedText = '';
var isDark = location.search.indexOf('dark=1') >= 0;
window.Office = {
  AsyncResultStatus: { Succeeded: 'succeeded', Failed: 'failed' },
  CoercionType: { Text: 'text' },
  EventType: { DocumentSelectionChanged: 'documentSelectionChanged' },
  context: {
    officeTheme: { bodyBackgroundColor: isDark ? '#1f1f1f' : '#ffffff' },
    document: {
      url: 'C:/synthetic/check.docx',
      settings: {
        get: function (key) { return settingsStore[key]; },
        set: function (key, value) { settingsStore[key] = value; },
        remove: function (key) { delete settingsStore[key]; },
        saveAsync: function (cb) { if (cb) cb({ status: 'succeeded' }); }
      },
      getSelectedDataAsync: function (type, cb) {
        if (cb) cb({ status: 'succeeded', value: window.__selectedText });
      },
      addHandlerAsync: function (type, handler, cb) {
        window.__officeReadSelection = handler;
        if (cb) cb();
      }
    },
    diagnostics: { platform: 'PC', version: '16.0.9126' }
  }
};
window.startStubPane = function () {
  if (typeof window.Office.initialize === 'function') window.Office.initialize();
};
```

### 2.4 Stand-in Hub

**Job:** answer the hub routes the pane asks for without a real network/hub.
**Inputs:** `XMLHttpRequest` calls from `@stylistic/hub-client`.
**Outputs:** deterministic JSON responses and a request log.

In this run the page had **no** `stylistic-hub-token` meta, so `readToken` threw, `loadPreferences` silently returned and `lazyHub` caught the refusal: the request log was `[]` for every run. The stub still implemented these routes so adding a test token next time exercises them:

| When | Method/path (GET has `_=<cachebug>` added by the client) | Shape the pane expects |
|---|---|---|
| Mount, preferences load | `GET /api/v1/preferences` | `{"correctionInstructions":null,"correctionInstructionsMaxLength":4000}` |
| Mount, availability check | `GET /api/v1/inquiries/availability` | `{"available":false,"progress":false}` (or `{available:true,progress?:boolean,...}`) |
| Accept or reject a marked card | `POST /api/v1/feedback` | body `{suggestionId,action:"accept"\|"reject",comment?,proposal?,consulted?}`; any 2xx `{}`; failures are swallowed by the pane |
| Not exercised here (source-only) | `GET /api/v1/status`, `POST /api/v1/documents/{id}/analyses`, `GET /api/v1/analyses/{id}`, `POST /api/v1/diagnostics/apply-failures`, inquiry routes | normal hub API shapes; this check used a restored ledger and never called them |

Order observed/known from the mount path: `restore()` reads the ledger and Word control tags without HTTP; `loadPreferences(ctx, false)` calls `hub.preferences()` first (when a token exists); `detectInquiries(ctx)` then calls `inquiries.inquiryAvailability()` (through `lazyHub`, asynchronous). The exact wire ordering with a token was not observed in this run; mark that as source-inferred.

```js
function FakeXHR() {
  this.readyState = 0; this.status = 0; this.responseText = '';
  this.onload = null; this.onerror = null; this.ontimeout = null; this.onreadystatechange = null;
  this._method = 'GET'; this._url = '';
}
FakeXHR.prototype.open = function (method, url) { this._method = method; this._url = String(url); };
FakeXHR.prototype.setRequestHeader = function () {};
FakeXHR.prototype.send = function (body) {
  var self = this;
  window.__requests.push(this._method + ' ' + this._url);
  window.setTimeout(function () {
    var path = self._url.replace(/^[a-z]+:\/\/[^/]*/i, '')
      .replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '');
    self.status = 200;
    if (path === '/inquiries/availability') self.responseText = '{"available":false,"progress":false}';
    else if (path === '/preferences') self.responseText = '{"correctionInstructions":null,"correctionInstructionsMaxLength":4000}';
    else self.responseText = '{}';
    self.readyState = 4;
    if (self.onload) self.onload();
    if (self.onreadystatechange) self.onreadystatechange();
  }, 0);
};
window.XMLHttpRequest = FakeXHR;
```

For the future one stand-in Hub shared by all hosts, the same routes/shapes should live in one loopback HTTP server or one shared fixture router; this in-page transport was enough for the restore-only check and proved that no accidental network call occurs.

### 2.5 Browser bridge and measurement helpers worth keeping

**Job:** expose only what the PowerShell host needs, using ES5-compatible code, and read geometry/state from the real DOM.
**Inputs:** called by `webBrowser.Document.InvokeScript(name, args)`.
**Outputs:** strings (JSON serialized) or booleans.

Important IE11 details:

- No `new Event(...)`; use the `HTMLEvents` shim below for `scroll` and `resize`.
- `focusin` works and bubbles; calling `.focus()` on chips in tab order exercised the same `revealFocusedChip` path as Tab.
- Use class/data-attribute selectors; avoid `Element.closest`.
- Return JSON strings to PowerShell instead of complex COM objects.

```js
window.__requests = window.__requests || [];
window.__deletedTags = window.__deletedTags || {};

function fire(target, type) {
  var ev;
  if (document.createEvent) {
    ev = document.createEvent('HTMLEvents');
    ev.initEvent(type, true, false);
    target.dispatchEvent(ev);
  } else if (target.fireEvent) {
    ev = document.createEventObject();
    target.fireEvent('on' + type, ev);
  }
}
function all(parent, selector) {
  var out = [], nodes = (parent || document).querySelectorAll(selector);
  for (var i = 0; i < nodes.length; i++) out.push(nodes[i]);
  return out;
}
function one(selector) { return document.querySelector(selector); }
function rect(node) {
  if (!node) return null;
  var r = node.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}
function textOf(node) { return node ? String(node.textContent || '') : ''; }
function styleOf(node, prop) {
  return node ? window.getComputedStyle(node, null).getPropertyValue(prop) : null;
}
function docInfo() {
  var de = document.documentElement, body = document.body;
  var list = one('.results-scroll'), app = one('.app'), appBody = one('.app-body');
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scrollHeight: de.scrollHeight, clientHeight: de.clientHeight, scrollTop: de.scrollTop,
    bodyScrollHeight: body.scrollHeight, bodyScrollTop: body.scrollTop,
    appScrollTop: app ? app.scrollTop : null,
    appBodyHeight: appBody ? appBody.clientHeight : null,
    listClientHeight: list ? list.clientHeight : null,
    listScrollHeight: list ? list.scrollHeight : null,
    bodyBackground: styleOf(body, 'background-color')
  };
}
function railInfo() {
  var row = one('.filter-selected-row'), wrap = one('.rail-wrap'), vp = one('.rail-viewport');
  var prev = one('.rail-btn.prev'), next = one('.rail-btn.next');
  var chips = all(document, '.filter-selected-row .rail-track .chip');
  return {
    rowClass: row ? row.className : null,
    rowClientWidth: row ? row.clientWidth : null,
    wrapClass: wrap ? wrap.className : null,
    viewportClientWidth: vp ? vp.clientWidth : null,
    viewportScrollWidth: vp ? vp.scrollWidth : null,
    viewportScrollLeft: vp ? Math.round(vp.scrollLeft * 100) / 100 : null,
    prev: prev ? { display: styleOf(prev, 'display'), disabled: prev.disabled, rect: rect(prev) } : null,
    next: next ? { display: styleOf(next, 'display'), disabled: next.disabled, rect: rect(next) } : null,
    fadeLeft: styleOf(one('.rail-fade.left'), 'display'),
    fadeRight: styleOf(one('.rail-fade.right'), 'display'),
    sameRow: (function () {
      if (chips.length < 2) return true;
      var top = rect(chips[0]).top;
      for (var i = 1; i < chips.length; i++) if (Math.abs(rect(chips[i]).top - top) > 0.5) return false;
      return true;
    })(),
    chips: chips.map(function (c) {
      return {
        label: textOf(c.querySelector('.chip-label')),
        aria: c.getAttribute('aria-label'),
        height: rect(c).height,
        rect: rect(c),
        font: styleOf(c, 'font-family'),
        background: styleOf(c, 'background-color'),
        active: c.getAttribute('aria-pressed')
      };
    })
  };
}
function closedInfo() {
  var filters = one('.filters');
  return JSON.stringify({
    height: filters ? rect(filters).height : null,
    triggerText: textOf(one('.filter-trigger')),
    filterChildren: filters ? Array.prototype.map.call(filters.children, function (n) { return n.className; }) : [],
    chips: all(document, '.filter-selected-row .rail-track .chip').map(function (c) {
      return { label: textOf(c.querySelector('.chip-label')), height: rect(c).height, top: rect(c).top, rect: rect(c) };
    }),
    panelPresent: !!one('.filter-panel'),
    rail: railInfo(),
    doc: docInfo(),
    cardCount: all(document, '.card').length,
    empty: one('.empty-wrap') ? { message: textOf(one('.empty')), button: textOf(one('.empty-wrap .btn')) } : null
  });
}
function openInfo() {
  var panel = one('.filter-panel'), groups = all(document, '.filter-group');
  var clear = one('.filter-panel-foot .btn');
  return JSON.stringify({
    height: rect(one('.filters')).height,
    panelMarginTop: styleOf(panel, 'margin-top'),
    labels: all(document, '.filter-group-label').map(textOf),
    groups: groups.map(function (g) {
      return {
        label: textOf(g.querySelector('.filter-group-label')),
        rect: rect(g),
        chips: all(g, '.chip').map(function (c) {
          return {
            label: textOf(c.querySelector('.chip-label')),
            count: textOf(c.querySelector('.chip-count')),
            pressed: c.getAttribute('aria-pressed'),
            background: styleOf(c, 'background-color'),
            height: rect(c).height
          };
        })
      };
    }),
    pressed: all(document, '.filter-panel .chip[aria-pressed="true"]').map(function (c) {
      return textOf(c.querySelector('.chip-label'));
    }),
    clear: clear ? { text: textOf(clear), disabled: clear.disabled } : null,
    railPresent: !!one('.filter-selected-row'),
    doc: docInfo(),
    list: one('.results-scroll') ? {
      clientHeight: one('.results-scroll').clientHeight,
      scrollHeight: one('.results-scroll').scrollHeight
    } : null
  });
}
function resetFilters() {
  var t = one('.filter-trigger');
  if (!t) return;
  if (t.getAttribute('aria-expanded') !== 'true') t.click();
  var clear = one('.filter-panel-foot .btn');
  if (clear && !clear.disabled) clear.click();
  t = one('.filter-trigger');
  if (t.getAttribute('aria-expanded') === 'true') t.click();
}
function choose(group, value) {
  var chip = one('.filter-panel [data-filter-group="' + group + '"][data-filter-value="' + value + '"]');
  if (chip) chip.click();
}
function h_ready() { return !!one('.filters') && !!one('.results-scroll') && document.readyState === 'complete'; }
function h_engine() {
  return JSON.stringify({
    documentMode: document.documentMode,
    userAgent: navigator.userAgent,
    innerWidth: window.innerWidth, innerHeight: window.innerHeight,
    themeHref: one('#theme-css') ? one('#theme-css').getAttribute('href') : null,
    bodyBackground: styleOf(document.body, 'background-color')
  });
}
function h_status() {
  return JSON.stringify({
    errors: window.__errors.slice(), requests: window.__requests.slice(),
    loadError: all(document, '.load-error').map(textOf), deletedTags: window.__deletedTags
  });
}
function h_reset() { resetFilters(); return closedInfo(); }
function h_select(categoriesCsv, statesCsv) {
  resetFilters();
  var t = one('.filter-trigger'); t.click();
  var cats = categoriesCsv ? categoriesCsv.split(',') : [];
  var states = statesCsv ? statesCsv.split(',') : [];
  for (var i = 0; i < cats.length; i++) choose('categories', cats[i]);
  for (i = 0; i < states.length; i++) choose('states', states[i]);
  t = one('.filter-trigger'); t.click();
  return closedInfo();
}
function h_openPanel() { var t = one('.filter-trigger'); if (t.getAttribute('aria-expanded') !== 'true') t.click(); return openInfo(); }
function h_closePanel() { var t = one('.filter-trigger'); if (t.getAttribute('aria-expanded') === 'true') t.click(); return closedInfo(); }
function h_choose(group, value) { choose(group, value); return openInfo(); }
function h_clearPanel() { var c = one('.filter-panel-foot .btn'); if (c && !c.disabled) c.click(); return openInfo(); }
function h_emptyClear() { var b = one('.empty-wrap .btn'); if (b) b.click(); return closedInfo(); }
function h_dispatchResize() { fire(window, 'resize'); return closedInfo(); }
function h_selection(text) { window.__selectedText = text; if (window.__officeReadSelection) window.__officeReadSelection(); return JSON.stringify(docInfo()); }
```

Additional bridge actions used in the full run (same pattern): `h_arrows()` recorded every click’s scrollLeft/disabled/fade; `h_focusLoop()` called `.focus()` on each chip and recorded visibility/arrows; `h_focusRedraw(tag)` recorded active label/scrollLeft, triggered a selection redraw, then recorded again; `h_removals()` clicked chips in order and recorded focus labels; `h_resolveStart(action)` clicked the first pending card’s accept/reject button; `h_resolveState()` returned pending/accepted/rejected counts and ids; `h_docScroll()` set document/body `scrollTop=120` and list `scrollTop=200` and read them back; `h_listReach()` set the list to max scroll and checked the last card box.

### 2.6 PowerShell host script

**Job:** own the off-screen WebBrowser, load the page, invoke the bridge, resize, capture PNGs and collect results.
**Inputs:** `-Theme light|dark -Width 320 -Height 700` (and `-Root`).
**Outputs:** `results/<theme>-<w>x<h>.json`, PNGs in `screens/`, exit 0/1.

An earlier copy used `DrawToBitmap`; this is the cleaned version with the final `PrintWindow` capture and `try/finally` cleanup (the original script disposed at the end but was not wrapped in `finally`; the library must do that).

```powershell
param(
  [ValidateSet('light','dark')][string]$Theme = 'light',
  [int]$Width = 320,
  [int]$Height = 700,
  [string]$Root = (Join-Path $PSScriptRoot '.')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;
public class QuietForm : Form {
  protected override bool ShowWithoutActivation { get { return true; } }
}
public class Capture {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
}
"@

$screens = Join-Path $Root 'screens'
$results = Join-Path $Root 'results'
New-Item -ItemType Directory -Path $screens -Force | Out-Null
New-Item -ItemType Directory -Path $results -Force | Out-Null

$script:wb = $null
$script:form = $null

function Js([string]$name, [object[]]$a = @()) {
  if ($a.Count -gt 0) { return $script:wb.Document.InvokeScript($name, $a) }
  return $script:wb.Document.InvokeScript($name)
}
function Pump([int]$ms = 60) {
  $end = (Get-Date).AddMilliseconds($ms)
  while ((Get-Date) -lt $end) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 15
  }
}
function WaitReady() {
  $deadline = (Get-Date).AddSeconds(30)
  while ((Get-Date) -lt $deadline) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 50
    try {
      if ($script:wb.ReadyState -eq [System.Windows.Forms.WebBrowserReadyState]::Complete -and
          $script:wb.Document -ne $null -and (Js 'h_ready') -eq $true) {
        Pump 150
        return
      }
    } catch {}
  }
  throw 'pane did not become ready'
}
function Obj([string]$json) { return ($json | ConvertFrom-Json) }
function Shot([string]$name) {
  Pump 350
  $bmp = New-Object System.Drawing.Bitmap($script:wb.Width, $script:wb.Height)
  try {
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $hdc = $g.GetHdc()
      try {
        if (-not [Capture]::PrintWindow($script:wb.Handle, $hdc, [uint32]0)) {
          throw "PrintWindow failed for $name"
        }
      } finally { $g.ReleaseHdc($hdc) }
    } finally { $g.Dispose() }
    $bmp.Save((Join-Path $screens $name), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $bmp.Dispose() }
}
function Resize-Page([int]$w, [int]$h) {
  $script:form.ClientSize = New-Object System.Drawing.Size($w, $h)
  $script:form.Refresh()
  Pump 150
  $null = Js 'h_dispatchResize'
  Pump 120
}
function WaitResolution([string]$id, [string]$field) {
  $deadline = (Get-Date).AddSeconds(8)
  $last = $null
  while ((Get-Date) -lt $deadline) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 50
    $last = Obj (Js 'h_resolveState')
    if ($last.confirming -eq $false -and ($last.$field -contains $id)) { return $last }
  }
  return $last
}

$key = "$Theme-$($Width)x$($Height)"
$page = if ($Theme -eq 'dark') {
  "file:///$($Root -replace '\\','/')/pane-dark.html?dark=1"
} else {
  "file:///$($Root -replace '\\','/')/pane-light.html"
}

try {
  $script:form = New-Object QuietForm
  $script:form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
  $script:form.StartPosition = 'Manual'
  $script:form.Location = New-Object System.Drawing.Point(-3200, -3200)
  $script:form.ShowInTaskbar = $false
  $script:form.ClientSize = New-Object System.Drawing.Size($Width, $Height)

  $script:wb = New-Object System.Windows.Forms.WebBrowser
  $script:wb.Dock = 'Fill'
  $script:wb.ScriptErrorsSuppressed = $true
  $script:wb.IsWebBrowserContextMenuEnabled = $false
  $script:wb.AllowWebBrowserDrop = $false
  $script:form.Controls.Add($script:wb)

  $script:form.Show()
  $script:wb.Navigate($page)
  WaitReady
  $out = [ordered]@{ key = $key; engine = (Obj (Js 'h_engine')) }

  $out.closed0 = Obj (Js 'h_reset'); Shot "$key-closed-0.png"
  $out.closed1 = Obj (Js 'h_select' @('estilo', '')); Shot "$key-closed-1.png"
  $out.closed4 = Obj (Js 'h_select' @('estilo,ortografia', 'rejected,failed')); Shot "$key-closed-4.png"
  $out.closed9 = Obj (Js 'h_select' @('estilo,puntuacion,lexico,gramatica,tipografia,ortografia', 'accepted,rejected,failed')); Shot "$key-closed-9.png"

  $out.arrows9 = Obj (Js 'h_arrows')
  $out.fit1 = Obj (Js 'h_select' @('estilo', ''))
  $out.fourAtTarget = Obj (Js 'h_select' @('estilo,ortografia', 'rejected,failed'))
  Resize-Page 480 $Height
  $out.fourAt480 = Obj (Js 'h_closed')
  Shot "$key-closed-4-at480.png"
  Resize-Page $Width $Height
  $out.fourBack = Obj (Js 'h_closed')

  $out.openDefault = Obj (Js 'h_select' @('', ''))
  $out.openDefault = Obj (Js 'h_openPanel'); Shot "$key-open-default.png"
  $out.reachAtHeight = Obj (Js 'h_checkListReach')
  $out.openFour = Obj (Js 'h_select' @('estilo,ortografia', 'rejected,failed'))
  $out.openFour = Obj (Js 'h_openPanel'); Shot "$key-open-4.png"
  $out.reachFour = Obj (Js 'h_checkListReach')
  $out.openZero = Obj (Js 'h_select' @('estilo,ortografia', 'accepted'))
  $out.openZero = Obj (Js 'h_openPanel'); Shot "$key-open-zero.png"
  $null = Js 'h_closePanel'

  $out.choose = Obj (Js 'h_select' @('estilo,ortografia', 'rejected'))
  $out.removals = Obj (Js 'h_removals')
  $out.emptyState = Obj (Js 'h_select' @('tipografia', 'rejected')); Shot "$key-empty.png"
  $out.emptyCleared = Obj (Js 'h_emptyClear')
  $out.selectGroups = Obj (Js 'h_select' @('estilo,ortografia', 'rejected'))
  $null = Js 'h_openPanel'
  $out.afterTodasCategories = Obj (Js 'h_choose' @('categories', 'all'))
  $out.afterTodasStates = Obj (Js 'h_choose' @('states', 'all'))
  $null = Js 'h_choose' @('categories', 'estilo')
  $null = Js 'h_choose' @('categories', 'ortografia')
  $null = Js 'h_choose' @('states', 'rejected')
  $null = Js 'h_choose' @('states', 'failed')
  $out.severalBlue = Obj (Js 'h_open'); Shot "$key-open-several-blue.png"
  $out.clearedPanel = Obj (Js 'h_clearPanel')
  $out.closedAfterClear = Obj (Js 'h_closePanel')

  $out.focusSetup = Obj (Js 'h_select' @('estilo,puntuacion,lexico,gramatica,tipografia,ortografia', 'accepted,rejected,failed'))
  $out.focusLoop = Obj (Js 'h_focusLoop')
  $out.focusRedraw = Obj (Js 'h_focusRedraw' @('1'))
  Shot "$key-focus-redraw.png"
  $null = Js 'h_selection' @('')
  Pump 100

  $out.resolveSetup = Obj (Js 'h_select' @('estilo', ''))
  $out.countsBefore = Obj (Js 'h_openPanel')
  $null = Js 'h_closePanel'
  $startA = Obj (Js 'h_resolveStart' @('accept'))
  $out.resolveAcceptStart = $startA
  $out.resolveAfterAccept = WaitResolution $startA.id 'acceptedIds'
  $out.countsAfterAccept = Obj (Js 'h_openPanel')
  $null = Js 'h_closePanel'
  Shot "$key-after-accept.png"
  $startR = Obj (Js 'h_resolveStart' @('reject'))
  $out.resolveRejectStart = $startR
  $out.resolveAfterReject = WaitResolution $startR.id 'rejectedIds'
  $out.countsAfterReject = Obj (Js 'h_openPanel')
  Shot "$key-after-reject-open.png"
  $out.closedAfterReject = Obj (Js 'h_closePanel')

  $out.docScrollClosed = Obj (Js 'h_docScroll')
  $out.countsOpenFinal = Obj (Js 'h_openPanel')
  $out.docScrollOpen = Obj (Js 'h_docScroll')
  $out.reachFinal = Obj (Js 'h_checkListReach')
  $null = Js 'h_closePanel'

  $out.status = Obj (Js 'h_status')
  $out.finalDoc = Obj (Js 'h_doc')

  ($out | ConvertTo-Json -Depth 40) |
    Set-Content -Path (Join-Path $results "$key.json") -Encoding UTF8
  Write-Output "DONE $key"
} finally {
  if ($script:wb) { try { $script:wb.Dispose() } catch {} }
  if ($script:form) { try { $script:form.Close() } catch {}; try { $script:form.Dispose() } catch {} }
}
```

Observed results from this run (all four combinations): closed bar 69 px, chips 22 px, arrows step 0.8 viewport (192 at 320 / 160 at 280), open spacing 12 px, list reachable at 400 high (38 px tall, reached max scroll), focus survived redraw at scrollLeft 324, accept/reject changed state counts 2→3 and 2→3, document `scrollHeight` equaled viewport (700 / 400), zero `window.onerror`/load errors.

---

## 3. What failed or misled, and what worked instead

1. **IE11 has no `new Event(...)`.** `new Event('scroll')` and `new Event('resize')` threw `Object doesn't support this action` (`harness.js` lines), aborting the arrows walk and the synthetic resize dispatch. This briefly looked like a pane resize/scroll bug (`document scrollHeight` grew when the form resized), but it was the harness event constructor. Worked instead: `document.createEvent('HTMLEvents')` + `initEvent`, with a `createEventObject` fallback.

2. **`.rail-wrap` did not shrink in Trident.** With `-ms-flex: 1 1 auto; flex: 1 1 auto`, the wrap kept the content width (359 px for 4 chips, 802 px for 9) inside a 288 px row. The arrows rendered outside the row (left coordinate 398 or 842), at 4 filters both arrows were disabled, fades were absent and the rail had no real scrolling. Fix: `.rail-wrap { -ms-flex: 1 1 0px; flex: 1 1 0px; min-width: 0; }` in `taskpane.css`.

3. **IE11 then shrank the chips.** Once the wrap was constrained, `.rail-track` made the flex items shrink: 4 chips squeezed to fit 288 px, 9 chips became ~22 px each; `trackWidth` was 288 and no overflow/arrows appeared. IE11 does not honor the automatic minimum width of flex items the way modern browsers do. Fix: `.chip { -ms-flex: 0 0 auto; flex: 0 0 auto; }` in `chip.css`. Both fixes were first expressed as failing tests in `results.styles.test.ts` (two separate RED runs), then GREEN.

4. **Screenshots: `DrawToBitmap` lied by returning white.** It produced good PNGs for the first two captures, then 2407-byte all-white PNGs for every later look. `$wb.Refresh()` did not help. Moving the form on-screen with `SetWindowPos` also did not fix it and changed the foreground window; that approach was abandoned. `PrintWindow` with flag `2` (`PW_RENDERFULLCONTENT`) was blank; flag `0` on `$wb.Handle` worked repeatedly and gave the same image as the working `DrawToBitmap` capture. The child window `Internet Explorer_Server` also worked with flag `0`. Always assert the PNG is nonblank / changes between states, not just that a file exists.

5. **Trying to inject the real Tab key was a bad dead end.** `SendMessage(WM_KEYDOWN, VK_TAB)` to the IE server window did not move DOM focus and the foreground-window check changed; direct OS input injection was dropped. The final evidence for focus traversal uses `.focus()` on each chip in DOM order, which exercises the same `focusin` / `revealFocusedChip` code as Tab. Mark: real OS Tab/keyboard traversal was not tested.

6. **Missing hub token produced zero HTTP requests.** The harness page omitted `<meta name="stylistic-hub-token">`, so `readToken` failed; `loadPreferences` swallowed it and `lazyHub` caught the inquiry refusal. `status.requests` was `[]`. That is fine for a restore-only test but it means the preference/availability/feedback routes were not exercised. Add the meta token and the fake responses to test them.

7. **A minimal Word OOXML package is required for accept/reject.** `resolveChange` reads `control.getOoxml()`, runs the real `resolve` package logic, inserts the result and deletes the control. A stub without a valid flat-OPC package would fail resolution. The minimal package used is in section 2.3; it works with both accept and reject.

8. **Event/timing and resize tests were order-sensitive in the single-run script.** After accept/reject the counts change; screenshots took 350 ms each; we checked the same state multiple times. In the library split scenarios or reset/reload between them; use `waitForFunction` on a state predicate instead of sleeps.

9. **PowerShell 5.1 `Set-Content -Encoding UTF8` writes a BOM.** The JSON result files begin with U+FEFF; the Bun helper had to strip it before `JSON.parse`. Use UTF8 without BOM or parse with BOM tolerance.

10. **Tooling friction, not a product bug:** `python3` was not available in this Git Bash environment (used `bun -e`); writing temporary files outside the worktree triggered per-file permission prompts. The workaround was one session scratch folder under `$TMPDIR`, then one `cp -r` of only `screens/` and `results/` to the authorized temp folder. A future runner should create its scratch under the agreed temp root from the start.

11. **Observed but not investigated:** with the synthetic data open panel height was 231 px at 320 wide and 257 px at 280 wide. The artboard header mentions 257 px at 280 and 320. Difference at 320 is likely chip wrapping/font/vertical-gutter metrics (guess; not checked). It was not one of the eight acceptance checks; leave it for the Edge/artboard comparison in T3.

---

## 4. How the user's windows, files and settings were kept safe

**What was done**

- No real Word, no virtual machines, no installs, no network, no git writes. The only build command was `bun run build:module`; the bundle was loaded from `file://` with an in-page fake transport.
- The host form was off-screen at `(-3200, -3200)`, `ShowInTaskbar = false`, `FormBorderStyle = None`, and the form class overrode `ShowWithoutActivation => true`. The final scripts did not call `SetForegroundWindow`, `Activate`, `SendKeys`, or `SetWindowPos`.
- Registry was not modified. `documentMode` was already 11 because of the `X-UA-Compatible: IE=edge` meta. The conditional recovery (set `FEATURE_BROWSER_EMULATION` for our own host `.exe` only to `11001`, verify, delete in cleanup) was never needed.
- All temporary code, copied dist files, screenshots and JSON results lived in the one authorized temp folder / session scratch. Repo edits stayed inside the allowed surfaces; final `git status` showed only:
  - `odd/tasks/category-filters.md`
  - `plugins/word-legacy/src/taskpane/taskpane.css`
  - `plugins/word-legacy/src/ui/kit/chip/chip.css`
  - `plugins/word-legacy/src/ui/results/results.styles.test.ts`
- `dist/` and `.build/` are gitignored in the plugin and were left as the build expects them.

**What to improve because this run showed gaps**

- Early exploratory probes used a plain `Form` and `SetWindowPos`/`SendMessage`; those did change the foreground window once, which is why they were removed. The final run relied on `ShowWithoutActivation` but did not record a before/after `GetForegroundWindow()` assertion. The library driver must record the foreground handle before showing, assert it is unchanged after opening and after each action, and fail if it changed.
- The actual `run-trident.ps1` disposed the WebBrowser/form at the end but was not wrapped in `try/finally`; the cleaned script above fixes that. Cleanup must always run in `finally`/`afterEach`: dispose WebBrowser, close and dispose form, exit the host process, remove any registry override and kill/close the host even on assertion failure.
- Cleanup proof actually observed: four host scripts exited 0; registry query after the runs showed only the existing values under `HKCU\...\FEATURE_BROWSER_EMULATION` (unchanged); repo status showed only the four allowed files; artifacts were confined to the agreed folder; no port/listener was opened. No automated residual-process/window leak scan was run; add one to the library.

---

## 5. Common to every host vs host-specific, and proposal for the driver interface

**Common to all hosts**

- Synthetic fixtures (same 60-card review matrix, categories, unknown category, pending/accepted/rejected/failed).
- One stand-in Hub with deterministic routes/shapes and a request log; a local loopback server or shared router is better than the in-page fake for reuse across hosts.
- Test intentions and assertions written once: filter selection/counts, closed bar layout, rail arrows/fades, open panel spacing, focus after removal/redraw, empty state, accept/reject count changes, document scroll isolation, script-error collection, screenshots for human review.
- Cleanup wrapper (`try/finally`, `afterEach`) and error/console capture.
- Theme/viewport matrix (light/dark, 280x400, 320x700, plus 390/480 if the host allows).

**Only this host (Word legacy / Trident mshtml)**

- PowerShell/WinForms off-screen WebBrowser host; `QuietForm` / `ShowWithoutActivation`; IE=edge meta; optional FEATURE_BROWSER_EMULATION recovery; `documentMode`/UA check.
- `Office`, `Word.run` and `Office.context.document.settings` stubs; in-page `XMLHttpRequest` fake (or a real loopback Hub if the page gets a token); `file://` URLs.
- `InvokeScript` bridge, `PrintWindow` flag 0 capture, IE11 `HTMLEvents` shim, ES5-only bridge; `focus()` traversal instead of OS Tab injection.
- The Word-specific OOXML control package for resolve and the ledger restore path.

**Real Word host (not built here)** would need a Word automation driver (copy document, own Word process, open task pane/HTML URL), with the same page facade and clean-up/foreground checks; Electron/Edge/Obsidian hosts can hand a real Playwright `Page` to the same facade.

**Proposed in-house interface (few lines)**

```ts
// One driver per host; opens safely and always closes.
type HostDriver = {
  name: 'word-legacy' | 'word' | 'edge' | 'obsidian';
  open(opts: {
    theme: 'light' | 'dark';
    width: number; height: number;
    url: string;              // or page fixture
    hubUrl?: string;          // shared stand-in Hub
  }): Promise<HostSession>;
};

type HostSession = {
  page: HostPage;             // Playwright Page wrapper or mshtml bridge wrapper
  close(): Promise<void>;     // safe, idempotent; called from finally/afterEach
};

// Small facade the shared tests use; PlaywrightPage delegates to Playwright Page,
// MshtmlPage delegates to InvokeScript/PrintWindow.
type HostPage = {
  goto(url: string): Promise<void>;
  evaluate(fn: string, arg?: unknown): Promise<unknown>;
  click(selector: string): Promise<void>;
  focus(selector: string): Promise<void>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  waitFor(predicateOrSelector: string, timeoutMs?: number): Promise<void>;
  screenshot(path: string): Promise<Buffer>;
  errors(): string[];
  close(): Promise<void>;
};
```

For this host, `MshtmlPage.evaluate` would call the bridge; `screenshot` would use `PrintWindow(..., 0)`; `setViewportSize` would resize the host form and dispatch the `resize` shim; `close` would dispose the WebBrowser/form and assert cleanup.

---

## 6. Slowness, fragility, what it cannot check, and what to do first

**Slow or fragile**

- The pane fully redraws the 60-card list on each chip click/render; each of the four runs rendered the result screen many times. The PowerShell/COM `InvokeScript` bridge plus `DoEvents()` sleeps (15–50 ms), readiness polling and 350 ms screenshot pumps made each run take several seconds (the four-run loop completed in tens of seconds; exact per-step timing was not recorded).
- Timing is sleep-based, not state-based. Screenshots need a paint wait; outcomes depend on `DoEvents` pumping. The future library should use `waitFor` predicates and explicit readiness/repaint signals.
- The bridge is coupled to class names/data attributes and one scenario order; accept/reject mutates counts, so tests must isolate or reset state.
- IE11 quirks: `new Event` absent, old flexbox min-width behavior, `PrintWindow` capture behavior, BOM in PowerShell JSON. `FakeXHR` was an in-page transport; the actual real network path was not exercised (no token).
- File paths and relative CSS/HREFs matter; dark mode only works when both the page stylesheet and `Office.context.officeTheme.bodyBackgroundColor` agree.

**What it cannot check**

- Real Word 2016/2019 task pane, Office.js runtime, real Word tracked changes/comments/resolve, real Hub network/auth/retry/polling, real actual Hub HTML shell, and real human keyboard/IME/mouse input.
- The Edge/Chromium artboard comparison at 280/320/390/480 and the PNG review against `05-dos-filas.html` remain T3 work.
- IE DevTools console output is not available through WebBrowser; only `window.onerror` and the pane's `.load-error` note were observable. No console API output was collected.
- Real wheel events were not sent; document-scroll isolation was checked by setting `scrollTop` and reading it back. Real OS Tab key was not tested (DOM focus order was used instead).
- The open-panel height difference at 320 (231 measured vs 257 in the artboard header) was observed but not diagnosed.
- No automated assertion that the host never changes the user's foreground window or leaves no process/window/registry residue; those were only manually kept/verified as described above.

**What I would do first in the library**

1. Build the `HostDriver`/`HostPage` facade and always-run `close()` in `finally`/`afterEach`, with foreground-unchanged, no-residue and error-capture checks built into the driver.
2. Extract one shared fixture module + one local stand-in Hub server for all hosts; add a test token to the page and actually assert `/preferences`, `/inquiries/availability` and `/feedback` requests (and analysis routes later).
3. Add screenshot sanity checks (nonblank, changed bytes between states) and `PrintWindow` flag 0 capture for mshtml; replace DoEvents sleeps with `waitFor` predicates where possible.
4. Port this legacy suite as the first host driver, keeping the IE11 event shim and DOM-focus traversal documented as a limitation; then run one shared scenario against Edge/Playwright and legacy to prove the same tests run on both.
5. Run the Edge artboard comparison and real Word 2016/2019 host checks, closing T3; then add the real Word driver and review screenshots with the artboard copy.
