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
  artboard's order. States: Aceptadas, Rechazadas, No aplicadas. A suggestion whose category is not one
  of the known ones is counted in Todas and never disappears from the default list.
- **S3.** Several filters at once. Inside a group they add up; between groups they combine. No choice
  in a group means all of it. «Todas» in a group clears that group.
- **S4.** Counts: a category's count respects the chosen states, a state's count respects the chosen
  categories, «Todas» of a group is the total under the other group's choice. Every filter is shown
  even with 0. Cards still being confirmed in Word or pending review belong to no state filter, and
  cards keep the state bucket they have today (see `getResultsPanelCardBucket`).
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
- **T3.** Comparison with the artboard and host checks: render the real component in Edge at 280,
  320, 390 and 480 px, light and dark, compare computed styles and heights against
  `05-dos-filas.html`, review the PNGs, and run the checks.

## Log

- **L1.** «Implement the design artboard design/results-filters/05-dos-filas.html»
