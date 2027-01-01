# stylistic-modules — Agent Instructions

Monorepo of the modules (plugins) the Stylistic Hub installs. Bun workspaces: `plugins/*`, `packages/*`, `tools/*` (`tools/release`, `tools/e2e`).

## Rules

- **One direction.** Plugins depend on packages. A package never imports a plugin, and a plugin never imports another plugin.
- **Shared code goes in a package only when two plugins use it.** Code with one consumer stays in that plugin.
- **Lowest host first.** A package that `plugins/word-legacy` consumes must run in Internet Explorer 11: ES5 library only (no `Map`, `Set`, `Object.assign`, `String.startsWith`, `fetch`), checked by that plugin's `tsc` type check.
- **Packages are internal.** They export TypeScript source and are never published; each plugin bundles them with its own build.
- **A module keeps its identity.** Component id, Office id and manifest URLs are fixed by the hub ([add-in contract](https://github.com/Disble/stylistic-hub/blob/main/docs/addin-contract.md)); the plugin's `package.json` declares them under `stylisticModule`.
- **Type checking.** `bun check` everywhere except the ES5 workspaces (`plugins/word-legacy`, `packages/core`, `packages/design`, `packages/hub-client`), which keep `tsc`: `bun check` has no ES5 target and does not reject ES2015 library calls. Their `bun-controls.json` turns `bun check` off in `dharness check` (1.17.1 or later); a new ES5 workspace needs its own.
- **Do not name a script `check`.** `bun check` runs a script of that name instead of the type checker. The aggregate script is `verify`.

## Working here

- Each plugin has its own instructions; read them before touching it: `plugins/word/AGENTS.md`, `plugins/word-legacy/README.md`.
- Driving real Word on Windows (copies only, own process, task-pane clicks, screenshots, Office.js probes): `.claude/skills/word-automation/SKILL.md`.
- Checking or changing the shared pane or a plugin's UI in real Obsidian or Word (`tools/e2e`, opt-in): `.claude/skills/e2e-real-hosts/SKILL.md`.
- `bun run verify` at the root is what CI runs. Run it before pushing.
- Commit hooks run per workspace (`lefthook.yml`). `dharness check` is a local gate only, never CI.
- Conventional commits. A stable release tag must be on `main`. To release a module, follow `.claude/skills/module-release/SKILL.md`. Every module lives in a folder of its own (`x/x.ts`, `x/x.constants.ts`, `x/x.test.ts`), never flat in `src/`.
- Feature documents live in `odd/tasks/`.
