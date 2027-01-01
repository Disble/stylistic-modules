# Real-host E2E: plugin source and successful captures
Repository: stylistic-modules, feature/e2e-alpha. Separate from the Word proposal change.

## Specs
- S1. «si ves areas de mejora en la lib e2e, mejorala, eres libre de hacerlo» — «Añadir una forma de probar los cambios de otra copia del repositorio sin copiar la librería a mano y conservar capturas de las pruebas exitosas.»
- S2. «Mejorar la librería original para que el recorrido corto se pueda repetir sin modificar la carpeta del código que se prueba.»
- S3. «pero me referia a doc como la de un lib normal, tipo https://bun.com/docs/test/writing-tests, o la de webpack 5»

## Tasks
- [x] T3 · S1–S2 · Select the tested checkout and retain successful screenshots · worker (context backstop) · 0ccd716
- [x] T4 · S3 · User documentation for the library

## Log
- L1. «si ves areas de mejora en la lib e2e, mejorala, eres libre de hacerlo»
- L2. «Sí, mejorar la librería original». The earlier validation needed a temporary copy of tools/e2e and Playwright resolution in the plugin worktree. Keep the proven launch scripts and isolation. No changes to plugin or production code.
- L3. T3: 5 resolver tests passed; types and discovery (12 tests) passed. Real Obsidian run 1798824230100 and Word run 1798824332290 selected category-filters via STYLISTIC_E2E_PLUGIN_ROOT. Verified success.png in both. A temporary focused scenario exercised the new filter and Word paragraph alternative, then was removed from the suite. No real documents or installed Hub used.
- L4. 0ccd716: 116 changed lines. Native assessment medium, review not due (under_budget).
- L5. «pero me referia a doc como la de un lib normal, tipo https://bun.com/docs/test/writing-tests, o la de webpack 5». «Primeros pasos: instalar y ejecutar la primera prueba. Escribir una prueba: un ejemplo completo. Referencia: pane, host, comandos y variables como STYLISTIC_E2E_PLUGIN_ROOT. Problemas frecuentes: los fallos de Word y Obsidian que ya conocemos.» «y que toda la doc y lib e2e queden mergeado a la rama principal de trabajo, no aisla en una rama aparte; es para usarse y refinarse». feature/e2e-alpha was merged into feature/category-filters in fed7630. T4: getting-started, writing-tests, reference and troubleshooting pages; README token filled; skill links updated.
