# Real-host E2E notes

These are process notes from checking the shared pane in real programs: Word, Obsidian and Word before 2024 (mshtml/Trident). They are notes, not a library. No reusable E2E library exists yet.

## State and decision

- **Playwright as it is** for its Chromium/Electron hosts (Word WebView2, Obsidian).
- **A thin layer on top**: one host driver per program, one page facade, one stand-in Hub and one fixture model.
- **No other testing library** while this stays little code.
- **Use**: run before each beta, starting with Obsidian.
- **Word before 2024** cannot be attached to with Playwright. It gets the same page facade backed by a PowerShell/WinForms bridge and `PrintWindow`.
- **Checked**: real Word 16.0.20625, Obsidian 1.14.4 and the old engine through mshtml at commit `401f19b`. The interface below is a proposal; nobody built it yet.

## Notes

- [Word task pane](word.md)
- [Obsidian plugin](obsidian.md)
- [Word before 2024 (mshtml)](word-legacy.md)
- [Driving Word on Windows](../word-automation-windows.md)

## Merged interface (proposal)

The three notes proposed different shapes. This is the merged proposal.

```ts
type HostName = 'word' | 'obsidian' | 'word-legacy';

type HostDriver = {
  name: HostName;

  // Optional: materialize a document, vault or stub from the shared fixture.
  prepareFixture?(fixture: Fixture, workDir: string): Promise<PreparedFixture>;

  // Open the host safely in its own process/window and return a session.
  open(options: {
    fixture: Fixture | PreparedFixture;
    workDir: string;                 // scratch under an ignored folder
    hubUrl: string;                  // shared stand-in Hub
    theme: 'light' | 'dark';
    width: number;
    height: number;
  }): Promise<HostSession>;
};

type HostSession = {
  page: HostPage;                    // Playwright page, or the legacy bridge wrapper
  frame?(): Promise<HostPage>;       // pane iframe; otherwise the same page
  setTheme(theme: 'light' | 'dark'): Promise<void>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  evidence(): Promise<HostEvidence>; // console, page errors, requests, hub calls
  close(): Promise<void>;            // idempotent; always called in finally
};

// The small facade the shared tests use.
type HostPage = {
  goto(url: string): Promise<void>;
  evaluate(fn: (...args: unknown[]) => unknown, arg?: unknown): Promise<unknown>;
  click(selector: string): Promise<void>;
  focus(selector: string): Promise<void>;
  waitFor(predicateOrSelector: string, timeoutMs?: number): Promise<void>;
  screenshot(path: string): Promise<Uint8Array | void>;
  errors(): string[];
};

// Shared, host-independent.
function createStandInHub(input: {
  fixture: Fixture;
  port: number;
  https?: boolean;
}): Promise<{ url: string; close(): Promise<void>; log: RequestLog }>;

function runCheckSuite(
  session: HostSession,
  options: { checks?: string[]; screenshots: string; evidence: string }
): Promise<Evidence>;
```

- **Word driver**: takes the fixture, work dir, Hub URL, theme and size; prepares the docx and ledger; registers an asserted-new lab id; launches its own `WINWORD.EXE /x`; returns a Playwright `page` attached over CDP by the lab URL. `frame()` is the page.
- **Obsidian driver**: takes the same options; prepares the vault, profile and `reviews.json`; launches its own Electron process; returns a Playwright `page`; `frame()` finds the `about:srcdoc` pane frame.
- **Word legacy driver**: takes the same options; builds light/dark pages and the stub host; returns a `HostPage` implemented with `InvokeScript`, the IE11 event shim and `PrintWindow`; `frame()` is the page.
- **Cleanup always runs**:

```ts
let hub, session;
try {
  hub = await createStandInHub({ fixture, port, https: true });
  session = await driver.open({ fixture, workDir, hubUrl: hub.url, theme: 'light', width: 320, height: 700 });
  await runCheckSuite(session, { checks, screenshots, evidence });
} finally {
  await session?.close(); // close owned process/window, remove manifest/locks, release CDP/listener
  await hub?.close();
}
```

`close()` must be safe to call twice. The driver also records a leak proof: baseline host PIDs unchanged, no owned process, listener, registry value or lock file left.

## One stand-in Hub and one synthetic fixture

The notes used different Hub setups and different card matrices. Differences are listed here so the first version settles them once.

| Topic | Word | Obsidian | Word legacy |
|---|---|---|---|
| Hub position | HTTPS `localhost:3012`, also serves the pane | HTTP `127.0.0.1:41733`, separate origin | In-page `FakeXHR`, `file://`, no port |
| Token | Meta tag injected in `taskpane.html`; value not checked | `data.json` token must match the HMAC proof | None in this run |
| Proof | None | `GET /hub-proof` HMAC before body requests | Not exercised |
| Route to Hub | `location.origin + /api/v1` | Runtime rewrite of hardcoded `41732` to `41733` | None; route shapes source-inferred |
| Cards | 61 (39 pending, 6 accepted, 6 rejected, 10 failed) | 60 (24 pending, 12 accepted, 12 rejected, 12 not applied) | 60 (22 pending, 13 accepted, 12 rejected, 13 failed) |
| Unknown category | `Categoría desconocida` (1 pending) | `coherencia` | `Cohesión` |
| Ids | `c0ffee0000000001` … | `c0de000000000001` … | `syn01` … |
| Zero cells | Tipografía + No aplicadas | Puntuación/Rechazadas, Tipografía/No aplicadas, coherencia/Aceptadas | Tipografía/Rechazadas, Puntuación/Aceptadas |
| Special cases | Every pending entry needs a real Word wrapper | Two pending cards are comment-only | Minimal OOXML package for resolve |

- **Settled**: one route set under `/api/v1` plus `/hub-proof` for Obsidian; one request log; optional HTTPS; CORS always; token checked only where the host requires proof. Responses accept the superset of fields: availability flags with optional `models`/`defaultModel`, inquiry `threadId/answer/sources/alternatives/activity/elapsedMs`, `preferences` with max length, `feedback` and `diagnostics/apply-failures` returning `{ok:true}`. The Word pane needs same-origin static serving; Obsidian needs the runtime rewrite.
- **Named, not settled**: the exact card matrix, ids and unknown-category label. The first version must pick one matrix and derive each host's seed from it. Constraints from all three: six known categories plus one unknown; at least one zero count cell; pending entries count in the total; Word needs a real wrapper for each pending entry.

Response differences still to normalize: Word answered status as `1.7.0` and preferences with `correctionInstructionsMaxLength: 4000`; Obsidian answered status as `1.15.0` and its preferences shape has no max length; Word answers progress routes because `progress:false` was announced; Obsidian did not exercise progress; legacy exercised none of these.

## Safety checklist

- [ ] Record baseline PIDs of the user's Word/Obsidian before launch. Never focus, close, resize, read or automate them.
- [ ] Never open the user's document, vault, notes or settings. Work on a copy or a synthetic vault under the ignored work dir.
- [ ] Hash the template before and after copying; assert it did not change.
- [ ] Launch only your own process: Word with `/x "<copy>"`; Obsidian with its own `--user-data-dir` and tracked PID. Never use `GetActiveObject`.
- [ ] Never touch the installed Hub ports `41730–41732`, its files or its registrations. Serve the stand-in on loopback on another port.
- [ ] Do not call the real network or model. Block external DNS for Obsidian; for legacy use `file://` with no port.
- [ ] Assert the lab manifest/registry value is absent before writing. Write only that value and remove only that value in cleanup.
- [ ] Close only the owned process: Word via `BindToMoniker` + `FullName` check + `Close(0)`/`Quit(0)`; force-stop only that PID. Obsidian: kill only the tracked PID tree.
- [ ] Clean in `finally`/`afterEach`: close process, remove manifest, stop server, remove `~$` locks with retries, remove scratch profiles, verify no listener/PID/registry residue.
- [ ] No global mouse/keyboard, no `SendKeys`, no foreground activation, no blind `WindowFromPoint` or synthetic drags. Select CDP pages by the lab URL, never `pages()[0]`.
- [ ] Guard analysis clicks: never click analyze on the whole document; use a small selection.
- [ ] Use unique scratch names to avoid Word recovery prompts. Remove only your own `DocumentRecovery` subkeys if a force-stop leaves one.
- [ ] Record the foreground window handle before and after opening/actions and fail if it changed (not done in the legacy run; required in the library).

## What the first version must have

- **Run one check by name**. Do not rerun the whole suite to get one missing check.
- **Reset state without reopening the program**: reload fixtures/reviews, reset filters, theme, width, focus and scroll; for Obsidian, disable/enable the plugin and re-install the redirect in the open window.
- **Record every figure from the first run**. The Obsidian suite was run whole three times for two missing figures; capture every measurement and screenshot the acceptance checks need on the first pass.
- **One open window for all checks**. Launch the host and its profile once, reuse it, and close it at the end.
- **Read-only pass first**: take the clean screenshots and layout figures before any mutating accept/reject/inquiry test.
- **Wait on signals**, not fixed sleeps: fresh pane request, fresh availability call, live CDP target, plugin/frame ready, resolution state, autosave.
- **Reset scroll before screenshots** and assert screenshots are non-blank and change between states.
- **Separate shared tests from host quirks**: shared tests use `data-testid` and semantic roles, never Spanish copy labels as selectors.

## Disagreements and open questions

**Disagreements between the notes**

- The three fixture matrices, ids, unknown-category labels and zero cells differ (table above). The Hub transports and token rules also differ.
- The driver shapes differed: Word proposed `launch` + `cleanup`; Obsidian proposed a `HostSession` with `frame`/`setTheme`/`setPaneWidth`; legacy proposed `open` + `HostSession`/`HostPage`. The merged interface above is a proposal, not a tested design.
- Readiness differs by host: Word needs three fresh signals; Obsidian needs CDP, trust, a clean plugin enable and frame readiness; legacy needs `ReadyState` plus `h_ready()`.
- Coverage differs: Word and Obsidian exercised the Hub with a token; legacy had no token, so its Hub routes were source-inferred and its request log stayed empty.

**Not proven**

- Word: real Word 2016; the splitter's real minimum width (280 px was checked only by CDP viewport emulation); dark theme in Word; real Hub streaming/progress/stop/retry/quota/network failures; real user documents; multi-document/multi-window; discard-all/undo/close-review flows; installed add-in coexistence; real screen-reader speech; the four-span remove+add diff case.
- Obsidian: the 390 px case in the real host (280/320/480 were run); real Hub/model replies; other Obsidian versions/platforms; why availability needed a clean plugin enable/disable; the white native scrollbar track in dark theme (cause found, not fixed); the 400 px height test needed a Win32 resize workaround.
- Word legacy: real Word 2016/2019 task pane, Office.js runtime, tracked changes/comments and resolve; real Hub network/auth; real OS keyboard/wheel/IME input (DOM focus and `scrollTop` were used); why the open panel measured 231 px at 320 px vs 257 px in the artboard header; console API output (only `window.onerror` was visible); automated foreground or residue checks.
