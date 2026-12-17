# Monorepo foundation

Objective: one repository holds every Stylistic module (plugin), shares what is generic, and releases each module to the hub.
Branch `feature/monorepo-foundation`. Delivery strategy `ask-on-risk`. Test runner: `bun run test` (vitest) inside each workspace.

## Specs

- **S1 — Monorepo base.** "sentar las bases del monorepo". From the first request: "crear un monorepo donde nosotros manejemos por packages de Bun todo lo que puede considerarse genérico hacia todos los plugins". Bun workspaces: `plugins/*` (one per host) and `packages/*` (internal, never published, exported as TypeScript source). Plugins depend on packages, never the other way round. One CI run checks every plugin, so a change in a shared package that breaks another plugin fails before merge ("actualizamos un plugin y se rompen los otros 4").
- **S2 — Migrate the two Word modules.** "Hacer la migración de los dos módulos que ya tenemos de Word." `stylistic-addon` → `plugins/word`, `stylistic-addon-legacy` → `plugins/word-legacy`, history kept. Component ids, Office ids, manifests and built output stay as they are. Each plugin's own checks pass from the monorepo.
- **S3 — Restructure as proposed.** "hacer todo el plan que has mostrado sobre reestructuración". The proposal named:
  - `packages/hub-contract`: types generated from the server's OpenAPI document, replacing the hand-written copies in both plugins.
  - `packages/hub-client`: endpoints, retry rule, version cut-offs; the HTTP transport is injected (`fetch` in Word, XHR in legacy).
  - `packages/core`: the domain both plugins duplicate (chunking, addressing, review ledger, preferences, diagnostics).
  - `packages/design`: UI texts, icons, tokens that both plugins duplicate.
  - `tools/release`: one copy of the pack-and-sign script.
  - Shared code that the legacy plugin consumes must run in Internet Explorer 11 (ES5 output).
- **S4 — Deploy to the hub.** "realices un despliegue de estos módulos hacia el hub." Both modules are released from this repository as signed components and listed in the hub catalog, so a hub installs them from here.

Out of this stage (not requested for it): a shared React UI package, any Google Docs or Obsidian code, archiving the old repositories.

## Tasks

- [ ] T1 (S1, S2) inline — workspace install, root hooks, plugin checks green from the monorepo.
- [ ] T2 (S1, S3) inline — `tools/release` single pack script; root CI for all plugins; per-plugin release workflow.
- [ ] T3 (S3) — `hub-contract` + `hub-client`, both plugins moved onto them.
- [ ] T4 (S3) — `core`, legacy copies replaced module by module.
- [ ] T5 (S3) — `design`.
- [ ] T6 (S4) — GitHub repository, publisher key, beta then stable release of both modules, catalog entries.

## Log

- **L1 (2026-12-17, user, verbatim):** "D:\dev\eln\stylistic\stylistic-modules, Ya lo creé por ti. Listo, entonces tu primer objetivo va a ser sentar las bases del monorepo. Hacer la migración de los dos módulos que ya tenemos de Word. Y evidentemente hacer todo el plan que has mostrado sobre reestructuración y esas cosas. Por último, para finalizar esta primera etapa, la idea sería que realices un despliegue de estos módulos hacia el hub. Después de eso ya podemos empezar a planificar la siguiente etapa, que va a ser con Google Docs."
- **L2 (2026-12-17):** Imported with `git subtree add`: `plugins/word` from `stylistic-addon` main `27452cc` (holds v1.4.2), `plugins/word-legacy` from `stylistic-addon-legacy` main `eeb4c05` (v0.1.1).
- **L3 (2026-12-17) — cut from the proposal:** the oasdiff comparison in this repository. The hub CI already fails on a breaking API change against the last `server-v*` tag (`stylistic-hub/.github/workflows/ci.yml`, job `api-contract`), so a second comparison here would check the same thing. This repository only needs the OpenAPI snapshot to generate types.
- **L4 (2026-12-17) — deploy prerequisite:** component signatures are scoped by publisher (`stylistic-hub/docs/keys.md`). Private keys exist only as GitHub secrets of the old repositories and cannot be read back, so this repository needs its own publisher key, created with the root key on the maintainer's machine (`update-key-list.ps1 -Rotate <publisher>`), after the hub script learns the new target.
