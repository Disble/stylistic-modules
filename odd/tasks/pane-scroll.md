# Pane scrolls as a whole — approved and fixed

User report, Word beta.5: «revisar este bug de scroll general de componente que desplaza todo el componente del taskpane mal.» Screenshot: list cut at the top, settings bar moved up, large empty area below, and a second scrollbar on the page. Approved fix: «Arreglar los dos sitios». Status: **fixed** in `packages/ui` (shared by Word and Obsidian); no source changes in `plugins/word-legacy` or `packages/design`.

## Cause

Each `ResultSuggestionCard` rendered a 1 px clipped live region, `data-testid="card-announcement"`, as a sibling of its `Card` inside the card's root `li` (`ResultSuggestionCard.tsx:438-445`). The `Card` is `position: relative`, but the root `li` had no `position` (`ResultSuggestionCard.styles.ts:7-13`). The announcement is `position: absolute` (`ResultSuggestionCard.styles.ts:335-342`), so with no positioned ancestor its containing block was `html`, not the `li` or `.results-panel`. The list's `overflow-y: auto` did not clip it, so 60 announcements stretched the document (~14.5k px) and wheel/focus scrolling chained to the document.

Introduced by `af63225` (`feat(review): use, edit and restore a pending proposal from the shared card`), which added `.sr` and the announcement span; present in beta.5 (`6a98631`).

The same pattern existed in the inquiry's «Diferencias» view: four `span.srOnly` elements inside `del`/`ins` (`InquiryAlternatives.tsx:143,147,155,159`) are absolutely positioned inside the scrolling inquiry log, whose ancestors had no `position`. In a long conversation with differences open they stretched the document too.

## Fix (both sites)

1. `packages/ui/src/taskpane/components/ResultSuggestionCard/ResultSuggestionCard.styles.ts`: `root` now has `position: "relative"`. The announcement is contained by its card and clipped by the list's scroll container.
2. `packages/ui/src/taskpane/components/InquiryAlternatives/InquiryAlternatives.styles.ts`: `diffText` (the nearest block ancestor of the four spans, inside the scrolling log) now has `position: "relative"`. They stay `position: absolute` 1×1 clipped spans with identical text and screen-reader output; only their containing block moved from `html` to `inquiry-difference-text`.

Test guard: the UI gate has no real-browser layout runner (the repository's only browser check is the mount-only `plugins/word/scripts/smokeTaskpaneBundle.mjs`, outside this edit surface), so the smallest guard was added to the existing `ResultSuggestionCard.styles.test.ts`: `keeps each absolutely positioned hidden child inside a positioned ancestor`, asserting `sr`/`srOnly` are absolute and `root`/`diffText` are relative. RED observed before the fix: card `root` expected `position: "relative"` and received only the list/margin/padding slots. GREEN after both fixes: 2 tests passed in that file.

## Final measurements (real sources, no injected CSS)

Harness in `C:/Users/User/AppData/Local/Temp/pane-scroll/` mounts the real `App` with 60 synthetic suggestions and the real taskpane CSS; Obsidian uses the same shared UI in Obsidian's `FRAME_PAGE` (iframe-like 320/280 px container). Data: `measures-final.json`; screenshots: `final-word-320x700.png`, `final-word-280x400.png`, `final-obsidian-320x700.png`, `final-obsidian-280x400.png`, plus prior `pane-scroll-before/after.png`.

| Harness | doc `scrollHeight` before → after | offenders | wheel list end | wheel settings | Tab max docTop | list scroll/client | filter top before/after list scroll | pixels before = after |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Word taskpane 320×700 | 14566 → **700** | 58 → **0** | 0 | 0 | 0 | 14521 / 587 | 64 / 64 | yes |
| Word taskpane 280×400 | 15886 → **400** | 60 → **0** | 0 | 0 | 0 | 15841 / 287 | 64 / 64 | yes |
| Obsidian frame 320×700 | 14566 → **700** | 58 → **0** | 0 | 0 | 0 | 14521 / 587 | 64 / 64 | yes |
| Obsidian frame 280×400 | 15886 → **400** | 60 → **0** | 0 | 0 | 0 | 15841 / 287 | 64 / 64 | yes |

- Document height equals the viewport in all four runs; wheel over the list at its end, wheel over the settings bar and 15 Tabs never moved document `scrollTop` (0). Focus and `scrollIntoView` of a far-down card stayed at docTop 0; the list scrolled itself to its max (13934/15554).
- List still scrolls: `scrollTop=500` reads 500; wheel at end keeps the list at its max while the document stays 0. Sticky filter bar stays at top 64 before/after list scroll.
- Cards look the same pixel by pixel: `#app-body` screenshot SHA-256 identical before/after for every row above.
- Announcements still work: 60 `role="status"` / `aria-live="polite"` regions; saving an edit still announces «Propuesta guardada. La sugerencia sigue pendiente.» with docTop 0.
- Inquiry with 12 synthetic turns: doc height equals viewport (320×700: 700; 280×400: 400) with differences closed and open. Before the fix, differences open gave 4325 (320×700) / 4724 (280×400) with 4 offenders. After: **0 offenders**, 4 hidden spans still 1×1 absolute and unchanged text (`[se quita:`, `]`, `[se añade:`, `]`), containing block `inquiry-difference-text`; wheel at end of the inquiry log docTop 0 and 8 Tabs max docTop 0.

## Other hidden/absolute elements audited (not fixed)

Looked through `packages/ui/src` for other absolutely positioned or visually hidden elements inside a scrolling container with no positioned ancestor. These have no positioned ancestor, but the harness showed **no increase in document height**, so they were listed and left unchanged:

- `AnalysisProgressHero.styles.ts:50` `srOnly` live region (`analysis-progress-hero-live`) inside the `.workflow` scroll: progress screen doc height stayed 700 / 400 (280×400 workflow scrollHeight 505); when the workflow scrolled, its box moved above the viewport (top -152.9) without growing the page.
- `AnalysisSectionPills.styles.ts:55` `srOnly` spans inside progress hero: at 280×400 their boxes reached bottom 448.1 (viewport 400), yet document `scrollHeight` stayed 400 (absorbed by the workflow scroll).
- `InquiryPanel.styles.ts:123` `sr` announcer (after the scrolling body): document height stayed the viewport in open and long inquiry states at both sizes.
- `InquiryComposer.styles.ts:32` `srOnly` label: inside viewport, document height stayed the viewport.
- `InquiryReference.styles.ts:161` `srOnly` spans: no positioned ancestor; with an open long reference detail at 280×400 the span stayed at y 165 inside the viewport and document height stayed 400.
- Already contained (`position: relative` parent) or fixed, hence not candidates: `AnalysisJourney` and `AnalysisQuillStage` roots, `ResultsSummaryChips` rail fades inside `railWrap`, `InquiryAnswer` citation `::after` inside its relative citation, `ResultSuggestionCard` stripe inside its relative `Card`, `ReviewToast` (`position: fixed`).

## Affected plugins / versions

- **Word `1.7.0-beta.5` and current HEAD (`cbb3926`)**: fixed via shared `@stylistic/ui` (Word consumes it directly).
- **Obsidian `0.2.0-beta.5` and current**: fixed via the same shared UI; verified in its own frame layout.
- **Word legacy (`word-legacy`)**: not affected; committed `cbb3926` (0.4.0-beta.6) and beta.5 already have `.card { position: relative; overflow: hidden }` with `sr-only card-live` inside it (`taskpane.css:135`, `card.helpers.ts:345-350`); measured doc 700 and wheel docTop 0. Its working tree was left untouched.
- **Confirmed in both real programs (2026-12-31)**: real Word 16.0.20625 and Obsidian 1.14.4 at 401f19b.

## Not proven

- Headless Edge with synthetic data, no Office.js/Obsidian shell; card heights/proportions differ from the user's screenshot, and headless Edge does not paint native document scrollbars in the PNGs.
- The inquiry overflow was reproduced with 12 synthetic turns and opened «Diferencias»; real long threads were not loaded from a hub.
- Test guard is a style assertion, not a layout test, because the UI gate has no browser runner.
