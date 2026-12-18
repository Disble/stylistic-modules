/**
 * Releases one plugin as a signed Stylistic Hub module: checks its build against
 * the hub module contract (stylistic-hub docs/addin-contract.md, Modules), then
 * packs and signs it with `packComponent`.
 *
 * The plugin's package.json carries what differs between modules:
 *   "stylisticModule": { "id", "kind", "officeId", "files"?, "requires"?, "provides"? }
 * (`officeId` and `files` belong to `kind` "office-addin"; an "obsidian-plugin" has neither.)
 *
 * Usage:
 *   bun tools/release/releaseModule.mjs --plugin <dir> --channel <stable|beta> --release-notes <url>
 */

import { createPrivateKey } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { packComponent } from "./packComponent.mjs";

/** The origin the hub serves every module from. */
const HUB_ORIGIN = "https://localhost:41730";

/** The folder every plugin lives in. */
const PLUGINS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../plugins");

/** The folder of the plugin `--plugin` names; refuses anything that is not a folder under plugins/. */
export function pluginRoot(plugin) {
  const root = resolve(PLUGINS_DIR, "..", plugin);
  if (!root.startsWith(PLUGINS_DIR + sep))
    throw new Error(`--plugin must name a folder under plugins/, got "${plugin}"`);
  return root;
}

/** What a built Obsidian plugin fails in the hub module contract: the three files Obsidian loads, with its manifest naming this module and version. */
function obsidianContractProblems(dist, id, version) {
  const manifestPath = join(dist, "manifest.json");
  const problems = [];

  if (!existsSync(manifestPath)) problems.push("dist/manifest.json is missing");
  else
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (manifest.id !== id) problems.push(`dist/manifest.json id is not ${id}`);
      if (manifest.version !== version) problems.push(`dist/manifest.json version is not ${version}`);
    } catch {
      problems.push("dist/manifest.json is not valid JSON");
    }
  for (const file of ["main.js", "styles.css"])
    if (!existsSync(join(dist, file))) problems.push(`dist/${file} is missing`);

  return problems;
}

/**
 * What a built module fails in the hub module contract; empty when it meets it.
 * The module's `kind` picks the contract: an Office add-in (the default) or an Obsidian plugin.
 * `version` is the package version an Obsidian manifest must carry.
 */
export function moduleContractProblems(dist, { id, kind, officeId, files = [] }, version) {
  if (kind === "obsidian-plugin") return obsidianContractProblems(dist, id, version);

  const manifestPath = join(dist, "manifest.xml");
  if (!existsSync(manifestPath)) return ["dist/manifest.xml is missing"];

  const manifest = readFileSync(manifestPath, "utf8");
  const panePath = join(dist, "taskpane.html");
  const pane = existsSync(panePath) ? readFileSync(panePath, "utf8") : "";
  const problems = [];

  if (!pane.includes("</head>")) problems.push("dist/taskpane.html has no </head>");
  if (!manifest.includes(`SourceLocation DefaultValue="${HUB_ORIGIN}/m/${id}/taskpane.html"`))
    problems.push(`dist/manifest.xml does not point under /m/${id}/`);
  if (manifest.includes("localhost:3000"))
    problems.push("dist/manifest.xml still names the development server");
  if (!manifest.includes(`<Id>${officeId}</Id>`))
    problems.push(`dist/manifest.xml does not carry the Office id ${officeId}`);
  for (const file of files)
    if (!existsSync(join(dist, file))) problems.push(`dist/${file} is missing`);

  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      plugin: { type: "string" },
      channel: { type: "string" },
      "release-notes": { type: "string" },
    },
  });
  const root = pluginRoot(values.plugin ?? "");
  const { version, stylisticModule } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (!stylisticModule) throw new Error(`${root}/package.json has no "stylisticModule"`);

  const problems = moduleContractProblems(join(root, "dist"), stylisticModule, version);
  if (problems.length > 0) throw new Error(`Hub module contract:\n${problems.join("\n")}`);

  const pem = process.env.STYLISTIC_COMPONENT_KEY;
  if (!pem)
    throw new Error("STYLISTIC_COMPONENT_KEY is not set: it holds the signing key's PKCS#8 PEM");

  await packComponent(
    {
      root,
      dir: "dist",
      out: "release",
      id: stylisticModule.id,
      kind: stylisticModule.kind,
      version,
      channel: values.channel ?? "",
      requires: stylisticModule.requires ?? {},
      provides: stylisticModule.provides ?? {},
      releaseNotes: values["release-notes"] ?? "",
    },
    createPrivateKey(pem)
  );
}
