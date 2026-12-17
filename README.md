# stylistic-modules

Every module (plugin) that the [Stylistic Hub](https://github.com/Disble/stylistic-hub) installs, one per host, with the code they share.

| Path | What it is |
|---|---|
| `plugins/word` | Word add-in for Word 2308 and later (`stylistic-word-addin`) |
| `plugins/word-legacy` | Word add-in for Word 2016 and 2019 (`stylistic-word-addin-legacy`) |
| `packages/*` | Internal packages the plugins share. Never published; each plugin bundles them |
| `tools/release` | Checks a build against the hub module contract, packs and signs it |

## Commands

Bun 1.4.5 or later.

| Command | What it does |
|---|---|
| `bun install` | Installs every workspace and the commit hooks |
| `bun run verify` | Runs each workspace's checks, tests and module build |
| `bun run verify` inside a plugin | The same for that plugin only |

## Releasing a module

Set the version in the plugin's `package.json`, merge, then push the tag `<plugin folder>-v<version>` (for example `word-v1.5.0`). A version `x.y.z` must be on `main` and goes to the stable channel; `x.y.z-beta.N` goes to the beta channel. The release workflow verifies the plugin, signs the component and publishes a GitHub release; the hub catalog then lists it ([signed releases](https://github.com/Disble/stylistic-hub/blob/main/docs/signed-releases.md)).
