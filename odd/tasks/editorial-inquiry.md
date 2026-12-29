# Editorial inquiry — first shared boundary
Feature branch: feature/editorial-inquiry from origin/main (c167a7b).
Workspace scope: openspec/changes/editorial-inquiry; this slice defines the initial question, not the full release.

## Specs
S1. «actualimente stylistic-modules es de dónde salen las releases; así que ya sabes. Bueno, si no hay más que definir, a documentar y empezar.»
S2. «Me parece el plan. Solo una cosa: esta feature se integra a los tres componentes de integración, obsidian, word, word before 2024. Todos tienen paridad en este tipo de funciones.»
S3. «En efecto, stylistic-addon es repo archived, así que el desarrollo de componentes nuevo siempre va al monorepo. Se lo construyó para tener paridad más ágil y consistente.»
S4. «Consulta con fuentes y alternativas (recomendada)» — «Desde Word podés investigar, contrastar y comparar propuestas. La consulta no modifica la sugerencia pendiente. Guardar y restaurar llegan en la segunda entrega.»

## Tasks
T1 | S1–S4 | inline: document delivery boundaries, ownership and parity in workspace OpenSpec and monorepo | in progress | pending
T2 | S1–S4 | inline: implement and test the shared initial-question payload against the three host constraints | pending | pending

## Log
L1. actualimente stylistic-modules es de dónde salen las releases; así que ya sabes. Bueno, si no hay más que definir, a documentar y empezar.
L2. The first delivery is read-only with respect to the document. Start from the selected card, fixed local context and the user's question. No publication, document mutation or archived plugin edits.
