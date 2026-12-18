---
name: module-release
description: >
  Publishes a version of a plugin as a signed Stylistic Hub module and lists it in the hub catalog.
  Trigger: release, publish a version, bump the version, tag word-vX.Y.Z, signed release, beta,
  publicar versión, sacar release, nueva versión del add-in.
---

# Releasing a module

A release is the GitHub release `<plugin>-v<version>` on Disble/stylistic-modules, where `<plugin>` is the folder under `plugins/` (`word`, `word-legacy`, `obsidian`). It holds `<module id>-<version>.zip`, `component.json` and `component.json.sig`, which `.github/workflows/release.yml` builds and signs when the tag is pushed. The zip is the plugin's `dist/`: a Word module holds `manifest.xml`, the task pane and its files; the Obsidian plugin (`kind` `obsidian-plugin`) holds `manifest.json`, `main.js` and `styles.css`. The format belongs to the hub: `docs/signed-releases.md` and `docs/addin-contract.md` in stylistic-hub `main`.

## Hard rules

- **One version source:** `version` in `plugins/<plugin>/package.json`: `x.y.z` (stable channel) or `x.y.z-beta.N` with N >= 1 (beta channel). Never edit a manifest version: each build writes it (Word `<Version>`: stable `x.y.z.0`, beta `x.y.z.N`; Obsidian `dist/manifest.json`: the package version as it is).
- **What the module declares** (id, Office id, scopes, Word range, role) lives in `stylisticModule` in the same `package.json`. When a plugin starts calling a new hub route group, add its scope there (stylistic-hub `docs/api.md`, Scopes) before releasing.
- **Tagging:** `<plugin>-v<version>`. A stable tag must be on a commit already on `main`; the workflow fails otherwise. A beta tag may sit on any branch. Never move or reuse a tag: a broken release is fixed with the next version.
- **Gate:** the workflow runs the plugin's `verify` (checks, tests, module build, and the bundle smoke test where the plugin has one) before it signs. Run `bun run verify` in the plugin locally first. Never make a person's manual check the gate.
- **Signing:** `STYLISTIC_COMPONENT_KEY` exists only as a repository secret (publisher `stylistic-modules` in the hub's `keys/keys.json`). Never ask for it, print it, or sign locally with it; local rehearsals use a throwaway key.
- **Irreversible:** a pushed tag publishes a signed artifact that cannot be cleanly undone. Never delete a release or tag without the maintainer.

## Steps

1. **Version.** Set `version` in `plugins/<plugin>/package.json`; commit as `chore(release): <plugin> <version>`. For a stable release, merge that commit to `main` through a pull request and wait for CI.
2. **Check locally.** In the plugin: `bun run verify`. Read `dist/manifest.xml`: `<Version>`, `<Id>` and `SourceLocation` under `https://localhost:41730/m/<module id>/`. For `obsidian`, read `dist/manifest.json`: `id` is the module id and `version` the package version.
3. **Tag and push.** `git tag -a <plugin>-v<version> <sha> -m "<plugin> <version>"`, then push the tag.
4. **Watch.** `gh run list --workflow release.yml --limit 1` until it completes; on failure `gh run view <id> --log-failed`. A failure before `gh release create` published nothing: fix and release the next version.
5. **Verify the published bytes** with the hub's own verifier and its key list on `main`:
   ```bash
   d=$(mktemp -d) && gh release download <plugin>-v<version> -R Disble/stylistic-modules -D "$d"
   (cd ../stylistic-hub && bun ../stylistic-modules/.claude/skills/module-release/verify-release.ts "$d" <version>)
   ```
   Expect `component: ok, artifact: ok`. The script imports the verifier from the hub's working tree: use a hub checkout on `main`. For `plugins/word`, also unzip the artifact and run `bun run smoke:bundle <folder>` on it.
6. **Catalog.** Hubs see a version only once `catalog/catalog.source.json` in stylistic-hub `main` lists it. In a hub worktree off `origin/main`:
   ```bash
   bun scripts/catalog/catalog-entry.ts --source catalog/catalog.source.json --component <component.json> \
     --publisher stylistic-modules \
     --release https://github.com/Disble/stylistic-modules/releases/download/<plugin>-v<version>/ \
     --asset <module id>-<version>.zip
   ```
   Open the pull request, merge it when its checks pass, then make sure the hub's `catalog.yml` ran on `main` (it signs and publishes the catalog).
7. **Beta.** The same steps with `x.y.z-beta.N` on any branch. A user gets it by switching that module to the Beta channel in the hub's Library; switching back to Stable returns to the newest stable.

## Report

Version and tagged commit, the release run and release URL, the verifier result, the zip size and sha256 prefix, and the catalog pull request. Report any failed or skipped step plainly.
