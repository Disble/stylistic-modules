# Category and state filters for the suggestion list

Approved filter area of the suggestion list in the shared panel (Word and Obsidian), plus the
selection, matching and count logic that Word before 2024 will reuse. Branch `feature/category-filters`
from `beta.5` (`a8074e5`). Spec: `design/results-filters/05-dos-filas.html` in the hub repository.

## Specs

- **S1.** The severity chips (Alta, Media, Baja) are replaced by category and state filters. Severity
  stays on the cards. «como usuario asiduo de la app me he visto usándolos prácticamente nunca esos
  filtros»; «mejores filtros serían los filtros de las clasificaciones, puntuación, léxico, estilo,
  ortografía, etc.»
- **S2.** Categories: the real suggestion categories with the labels the cards already use, in the
  artboard's order. States: Por revisar, Aceptadas, Rechazadas, No aplicadas. A suggestion whose category is not one
  of the known ones is counted in Todas and never disappears from the default list.
- **S3.** Several filters at once. Inside a group they add up; between groups they combine. No choice
  in a group means all of it. «Todas» in a group clears that group.
- **S4.** Counts: a category's count respects the chosen states, a state's count respects the chosen
  categories, «Todas» of a group is the total under the other group's choice. Every filter is shown
  even with 0. «Por revisar» matches the cards in the «Por revisar» section. Cards still being
  confirmed in Word remain outside the state filters (see `getResultsPanelCardBucket`).
- **S5.** Closed: top row with the «Filtros» button, with the number of chosen filters when there is
  any («Filtros (4)»); bottom row with the chosen filters as removable chips, or the default «Todas»
  chip, without × and not removable, when there is none. Removing the last one brings «Todas» back.
- **S6.** The bottom row is always one row. When it does not fit it scrolls horizontally with the
  ‹ › buttons and edge fade of the artboard, about one visible width per click, disabled at the ends;
  when it fits there are no arrows and no reserved space. It adapts when the pane is resized or shown
  after being hidden.
- **S7.** Open: the button toggles the inline panel, which pushes the list down and hides the bottom
  row; group labels, chips with counts, «Limpiar filtros» disabled when there is nothing to clear. It
  stays open while choosing. Only the button closes it.
- **S8.** The closed area has the same height with 0, 1, 4 and 9 filters. Spaces as in the artboard:
  8 px under the button when closed, 12 px between the button and «Categoría» and between groups when
  open.
- **S9.** The bar stays pinned at the top of the list as today, closed and open; with the panel open in
  a 400 px high pane the list must still be reachable.
- **S10.** Filters reset where the current filter resets today, and nowhere else. The empty result
  keeps «Sin sugerencias en este filtro.» with the artboard's button to clear the filters. The three
  sections (Por revisar, Revisadas, No aplicadas), «Descartar todas», focus handling and announcements
  keep working as today.
- **S11.** Keyboard and screen reader: real buttons, aria-expanded and aria-controls on «Filtros»,
  aria-pressed on the panel's chips, each removable chip says what it removes, and after removing one
  focus goes to the next chip, else the previous one, else the «Filtros» button. Neutral Spanish with
  «tú», no voseo.
- **S12.** Chips use the panel's font (today they fall back to the browser's). Only theme tokens for
  colors, so dark themes follow (Obsidian).

## Tasks

- [x] **T1.** Shared logic and panel: selection, matching and counts in `packages/core` (ES5 only, IE11);
  new copy in `packages/design`; replace `ResultsSummaryChips` and its single-filter state in
  `packages/ui` (Word and Obsidian share the panel); adapt existing tests that assert severity chips.
  Done in `cbb3926`.
- **T2.** Word before 2024: port the filter area to `plugins/word-legacy` reusing the core logic and
  the design copy, removing the old severity chip imports there.
- [x] **T3.** Comparison with the artboard and host checks: render the real component in Edge at 280,
  320, 390 and 480 px, light and dark, compare computed styles and heights against
  `05-dos-filas.html`, review the PNGs, and run the checks.

- [x] **T4.** «Por revisar» as the first state filter in the shared panel and Word before 2024 (S2, S4, L4).

## Log

- **L1.** «Implement the design artboard design/results-filters/05-dos-filas.html»
- **L2 (2026-12-31, evidence, T3 partial).** Real legacy pane in Trident (mshtml via PowerShell
  `System.Windows.Forms.WebBrowser`, off-screen, `document.documentMode` 11, `Trident/7.0`; no
  registry value was set) at 320 x 700 and 280 x 400, light and dark, with the built ES5 bundle,
  its CSS and 60 synthetic cards (six known categories, one unknown, pending, accepted, rejected and
  not applied). Two Trident flex defects were found and fixed: `.rail-wrap` kept its content width
  with `-ms-flex: 1 1 auto` (arrows fell outside the row and the rail had no real overflow), and
  with `1 1 0px` IE11 shrank the chips, so `.chip` got `-ms-flex: 0 0 auto`; both covered by
  `results.styles.test.ts` (RED then GREEN). Measured after the fix: closed bar 69 px and chips 22 px
  with 0, 1, 4 and 9 filters, one row, no row scrollbar and the pane font (S1, S2, S5, S6, S8, S12);
  arrows only on overflow, 0.8 viewport width per click, disabled ends, fades shown, adaptation on
  resize to 480 (S6); open panel with groups, counts, zeroes, several blue chips, «Limpiar
  filtros», 12 px top-to-group and last-chip-to-next-group, and the list reachable at 400 px high
  (S3, S4, S7, S8, S9); choosing, focus-following removal, «Todas», empty state and its button (S5,
  S10, S11); focus walk across nine chips and redraw preserving focus and rail scroll (S6, S11);
  accept and reject with a category filter updating counts; document `scrollHeight` equal to the
  viewport in closed, open and resized states; no `window.onerror` or load errors (S6, S10). T3
  stays open: the Edge artboard comparison at 280/320/390/480 and the real Word hosts are still to
  be run.
- **L3 (2026-12-31, evidence, T3 closed).** Real Word 16.0.20625 and Obsidian 1.14.4 on
  2026-12-31; all checks passed at 401f19b; the old engine was checked through mshtml. Not
  checked: real Word 2016, the splitter's real minimum width and dark theme in Word.
- **L4 (S2, S4).** «también, esto es para los plugins, estoy probando los filtros y me falta el filtro de Por revisar. También trabaja en eso. No debería ser complicado si la arquitectura esta bien hecha, si se complica es porque la arquitectura está mal hecha y habría que revisarla.»
- **L5 (2027-01-01, evidence, T4).** RED then GREEN in core, ui and word-legacy; all suites pass. Real
  Obsidian (run 1798824230100) and real Word (runs 1798824332290, 1798824958830): 60 cards, 24 pending,
  5 pending of Estilo, 60 after clearing. Word before 2024 was checked with unit tests only.
