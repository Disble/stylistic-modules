# Beta.5 — editorial inquiry QA
Modules only; feature/beta-5-qa from 3915256. Beta.4 approved. Forecast ~120 authored lines; ask-on-risk.
Reuse existing rendering and summary logic. No new dependencies, permission changes, prompt or filter work.

## Specs
S1. «la primera es una duda de markdown no renderizado» / «es markdown no renderizado o es así mismo el formato del texto». Render source excerpt emphasis, e.g. «*latinas*» and «*españolas*», like answers in Word, Obsidian and Word before 2024.
S2. «un bug con el contraste de un button en estado solid color y hover» / «hacer clic en este botón hace que no se vean las letras, revisar esto en los componentes shared». Keep the selected «Comparar con» chip legible under the pointer in Word and Obsidian.
S3. «el primero sí, el segundo no.» After an RAE lookup with no citations, show «Consultó la RAE · Sin citas · 11,6 s» (actual elapsed time) in all three plugins. Keep «¿Quieres que busque en la web?» and existing behavior.

## Tasks
- [x] T1 S1–S2 | modules: source excerpts and comparison hover | b7b0ce4 | 72 changed lines; medium under_budget not due; UI and legacy gates passed
- [ ] T2 S3 | modules: RAE activity summary | in progress

## Log
L1. listo, ya terminé las pruebas de QA. No veo problemas evidentes en la nueva feature. Así que la doy aprobada por QA. Para la siguiente beta hay que resolver el backlog más pronto. Mientras el backlog de rediseño de filtros y revisión de prompts para sugerencias quedan para la beta 6. Inicia las correcciones para la beta 5. Cuanto tengas espacio, vamos a revisar las métricas de las últimas iteraciones.
L2. T1 S1–S2: source excerpts render emphasis with `splitCitations` (same as answers) in shared and Word before 2024; the selected «Comparar con» chip keeps contrast on hover in shared. RED observed: packages/ui source excerpt failure (raw markdown); word-legacy source excerpt failure (raw markdown); browser fixture hover contrast 1.09 (rgb(245, 245, 245) on white). GREEN: packages/ui focused source + alternatives 2 files / 18 tests, word-legacy source 1 file / 11 tests; browser fixture excerpt `em` (latinas, españolas) and hover contrast 6.66 (rgb(17, 94, 163) on white). PRESERVE: packages/ui InquiryPanel 14 files / 70 tests, word-legacy 4 files / 28 tests. Gates corrected: legacy sources test has 499 nonblank lines (one complete excerpt HTML assertion), shared excerpt uses keyless nested composition inside the component. S3 unchanged.
L3. T2 S3 (RAE summary): `inquiryStepsSummary` now returns «Consultó la RAE · Sin citas · TIME» when there are no cited sources and a successful RAE step; citation summaries, generic no-source summaries and timing are unchanged. RED: core 1 failure (expected RAE summary, got Respondió sin fuentes), UI announcements 1 failure (11,6 s), legacy sources 1 failure (1,4 s). GREEN: `packages/core` inquirySession 1 file / 57 tests, `packages/ui` announcements 1 file / 5 tests, `plugins/word-legacy` sources 1 file / 11 tests. PRESERVE: UI sources + source selection 2 files / 16 tests; legacy sources + fidelity 2 files / 15 tests. Legacy source test remains 499 nonblank lines. Updated `docs/editorial-inquiry.md`; S1–S2 untouched.
