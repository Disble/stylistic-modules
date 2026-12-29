# Editorial inquiry — first shared boundary
Feature branch: feature/editorial-inquiry from origin/main (c167a7b).
Workspace scope: openspec/changes/editorial-inquiry; this slice defines the initial question, not the full release.

## Specs
S1. «actualimente stylistic-modules es de dónde salen las releases; así que ya sabes. Bueno, si no hay más que definir, a documentar y empezar.»
S2. «Me parece el plan. Solo una cosa: esta feature se integra a los tres componentes de integración, obsidian, word, word before 2024. Todos tienen paridad en este tipo de funciones.»
S3. «En efecto, stylistic-addon es repo archived, así que el desarrollo de componentes nuevo siempre va al monorepo. Se lo construyó para tener paridad más ágil y consistente.»
S4. «Consulta con fuentes y alternativas (recomendada)» — «Desde Word podés investigar, contrastar y comparar propuestas. La consulta no modifica la sugerencia pendiente. Guardar y restaurar llegan en la segunda entrega.»

## Tasks
T1 | S1–S4 | inline: document delivery boundaries, ownership and parity in workspace OpenSpec and monorepo | done | db3ce48
T2 | S1–S4 | inline: implement and test the shared initial-question payload against the three host constraints | done | 27cb826

T3 | S1–S4 | inline: shared hub-client `inquire()` and its word-legacy wrapper | done | 4426059
T4 | S1–S4 | question panel in the three plugins, from the approved mockups (L9) | approved, not started | pending

## Log
L1. actualimente stylistic-modules es de dónde salen las releases; así que ya sabes. Bueno, si no hay más que definir, a documentar y empezar.
L2. The first delivery is read-only with respect to the document. Start from the selected card, fixed local context and the user's question. No publication, document mutation or archived plugin edits.
L3. Scope and design in docs/editorial-inquiry.md match the workspace proposal and design. Five Given/When/Then scenarios checked structurally; OpenSpec CLI unavailable.
L4. Three new tests failed before implementation and passed after it. packages/core bun run verify passed (114 tests, ES5 typecheck). In-memory ES5 typecheck against actual Word shared Suggestion, legacy Suggestion and Obsidian Card returned zero diagnostics. No plugin runtime or Hub route yet.
L5. Next: Hub schema first, then generated contract and client. See workspace openspec/changes/editorial-inquiry/tasks.md. No component publication.
L6. T3 tested in hub-client (22 tests) and in the suites and type checks of the three plugins. No UI calls it yet and no plugin declares the `inquiries` scope.
L7. dharness 1.17.1 migration 10221f0, independently verified (5 of 5). Hooks 32b5016 type check core, design and hub-client with tsc.
L8. Hub side: stylistic-hub feature/editorial-conversation be8eeff, `POST /inquiries`, independently verified without blockers. Details in its odd/tasks/editorial-conversation.md.
L9. User approved the panel as the next block, before specialist sources, to judge real answers with their own texts: "yes, pero antes guarda snapshot de la sesión, que voy a compactar". Start by mapping where each plugin shows a card and can open a panel: packages/ui serves Word and Obsidian; word-legacy has its own ES5 UI. Mockups: stylistic-hub/design/editorial-query (approved up to 11). Only what the Hub already serves: question, answer, follow-ups, errors with the draft kept. No sources, alternatives, model choice or Word changes yet. Hide the entry when the Hub is too old or the scope is missing: older hubs drop an unknown scope and answer 401 or 404.
