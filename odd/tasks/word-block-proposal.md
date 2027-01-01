# Word: edit a proposal covering one complete paragraph
Repository: stylistic-modules, feature/category-filters. Keep existing filter work separate.
Risk: item 1 (preserve tracked document content and structure).

## Specs
- S1. «ok, guarda la premisa en engram y aplica el fix» — «Detectar si la sugerencia envuelve un párrafo completo o está dentro de él.» «Aplicar la sustitución sobre el contenido correcto, sin anidar párrafos.»
- S2. «Conservar formato, sangría, marcadores XML y control de cambios.» Regression: «No se pudo cambiar la propuesta. La sugerencia sigue como estaba.»
- S3. «Registrar la excepción real cuando falle, en lugar de silenciarla.»
- S4. «Sí, probar en las aplicaciones reales, pero tienes el workflowo corto y validado que hizo lib?»

## Tasks
- [x] T1 · S1–S3 · Correct Word block proposal updates with regression tests and safe error reporting · worker (context backstop), last guards by the parent · commit: the one that adds this file
- [x] T2 · S4 · Validate in isolated desktop Word on synthetic data using the real-host harness · parent · run 1798825444366

## Log
- L1. «ok, guarda la premisa en engram y aplica el fix»
- L2. Reproduced offline: w:body > wrapper > w:sdtContent contains customXmlInsRangeEnd, w:p with w:pPr, customXmlInsRangeStart. The paragraph itself contains range markers, the inner tagged insertion and a tracked deletion. Repackaging it as inline content throws “Unsupported element in paragraph: w:customXmlInsRangeEnd”; without markers it fails for w:p. The equivalent inline case succeeds. Only synthetic test content is authorized. Premise saved in Engram #14535.
- L3. T1 RED: nested block produced UnsupportedContent; no error log. 15 focused tests passed after repair. The user's saved block replay passed offline (single paragraph, unchanged attributes/indentation, 3 pairs of markers, original and new text). 12 byte-identical shared helper comparisons against 4125fc4. Additional verification requested for unrelated revisions, inherited XML namespaces and host error privacy.
- L4. T2: real Word WebView2, synthetic stand-in responses, run 1798824332290. «Por revisar» 60 → 24 → 5 → 60; «Consultar» saved the alternative in a single block with unchanged indentation, original text and TrackAll. Both passed, Word PID gone, registration removed.
- L5. «ya te he cambiado el modelo del verifier, valida y aplica». Independent verification blocked T1 twice; fixed test-first: unrelated revisions, revisions nested in deleted text, untracked text in or beside the mark, inherited namespaces, mark author, non-breaking hyphens, split or differently spaced original side, allowlisted diagnostics. Final recheck: no blockers.
- L6. The 49 marks of the user's copy, replayed offline with their stored anchors: 48 inline outputs identical to 4125fc4, the failing block mark now updates. File hash unchanged.
- L7. Real Word run 1798825444366 with a complete paragraph in the Quote style: style, indents, alignment, spacing, font, original text and TrackAll unchanged after saving the alternative. It ran before the list and section guard, which only adds a refusal.
- L8. Not checked in real Word: list items and section ends (refused), bookmarks, comment replies, another author's insertion inside the proposal. The verifier lists the last three as behavior inline marks already had.
