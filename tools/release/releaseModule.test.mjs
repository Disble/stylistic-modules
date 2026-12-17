import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { moduleContractProblems, pluginRoot } from "./releaseModule.mjs";

const scratch = [];
const module = {
  id: "stylistic-word-addin",
  officeId: "5d0c6b1e-7f2a-4c3e-9b8d-1a2f3e4c5d6e",
  files: ["commands.html"],
};

function manifestFor(id, officeId) {
  return `<OfficeApp><Id>${officeId}</Id><SourceLocation DefaultValue="https://localhost:41730/m/${id}/taskpane.html"/></OfficeApp>`;
}

function makeDist({ manifest = manifestFor(module.id, module.officeId), pane = "<html><head></head></html>", files = ["commands.html"] } = {}) {
  const dist = mkdtempSync(join(tmpdir(), "release-module-"));
  scratch.push(dist);
  if (manifest !== null) writeFileSync(join(dist, "manifest.xml"), manifest);
  writeFileSync(join(dist, "taskpane.html"), pane);
  files.forEach((file) => {
    mkdirSync(join(dist, file, ".."), { recursive: true });
    writeFileSync(join(dist, file), "x");
  });
  return dist;
}

afterEach(() => {
  scratch.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe("moduleContractProblems", () => {
  it("accepts a build that meets the hub module contract", () => {
    expect(moduleContractProblems(makeDist(), module)).toEqual([]);
  });

  it("checks an add-in that names its kind the same way as one that does not", () => {
    const addin = { ...module, kind: "office-addin" };
    expect(moduleContractProblems(makeDist(), addin, "1.0.0")).toEqual([]);
    expect(moduleContractProblems(makeDist({ manifest: null }), addin, "1.0.0")).toEqual([
      "dist/manifest.xml is missing",
    ]);
  });

  it("reports a missing manifest", () => {
    expect(moduleContractProblems(makeDist({ manifest: null }), module)).toEqual([
      "dist/manifest.xml is missing",
    ]);
  });

  it("reports a pane the hub cannot inject its token into", () => {
    expect(moduleContractProblems(makeDist({ pane: "<html></html>" }), module)).toEqual([
      "dist/taskpane.html has no </head>",
    ]);
  });

  it("reports a manifest that points outside the module's own path", () => {
    const dist = makeDist({ manifest: manifestFor("another-module", module.officeId) });
    expect(moduleContractProblems(dist, module)).toEqual([
      "dist/manifest.xml does not point under /m/stylistic-word-addin/",
    ]);
  });

  it("reports a manifest that still names the development server", () => {
    const manifest = `${manifestFor(module.id, module.officeId)}<IconUrl DefaultValue="https://localhost:3000/a.png"/>`;
    expect(moduleContractProblems(makeDist({ manifest }), module)).toEqual([
      "dist/manifest.xml still names the development server",
    ]);
  });

  it("reports a manifest with another Office id", () => {
    const dist = makeDist({ manifest: manifestFor(module.id, "00000000-0000-0000-0000-000000000000") });
    expect(moduleContractProblems(dist, module)).toEqual([
      "dist/manifest.xml does not carry the Office id 5d0c6b1e-7f2a-4c3e-9b8d-1a2f3e4c5d6e",
    ]);
  });

  it("reports a file the module declares and the build lacks", () => {
    expect(moduleContractProblems(makeDist({ files: [] }), module)).toEqual([
      "dist/commands.html is missing",
    ]);
  });
});

describe("moduleContractProblems for an Obsidian plugin", () => {
  const plugin = { id: "stylistic-obsidian", kind: "obsidian-plugin" };
  const VERSION = "0.1.0-beta.1";

  function makeObsidianDist({ manifest = { id: plugin.id, version: VERSION }, files = ["main.js", "styles.css"] } = {}) {
    const dist = mkdtempSync(join(tmpdir(), "release-obsidian-"));
    scratch.push(dist);
    if (manifest !== null)
      writeFileSync(join(dist, "manifest.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
    files.forEach((file) => writeFileSync(join(dist, file), "x"));
    return dist;
  }

  it("accepts a build with its manifest, main.js and styles.css", () => {
    expect(moduleContractProblems(makeObsidianDist(), plugin, VERSION)).toEqual([]);
  });

  it("does not ask an Obsidian build for the Word files", () => {
    expect(moduleContractProblems(makeObsidianDist(), plugin, VERSION)).not.toContain("dist/manifest.xml is missing");
  });

  it("reports a missing manifest", () => {
    expect(moduleContractProblems(makeObsidianDist({ manifest: null }), plugin, VERSION)).toEqual([
      "dist/manifest.json is missing",
    ]);
  });

  it("reports a manifest that is not JSON", () => {
    expect(moduleContractProblems(makeObsidianDist({ manifest: "{" }), plugin, VERSION)).toEqual([
      "dist/manifest.json is not valid JSON",
    ]);
  });

  it("reports a manifest with another id", () => {
    const dist = makeObsidianDist({ manifest: { id: "another-plugin", version: VERSION } });
    expect(moduleContractProblems(dist, plugin, VERSION)).toEqual([
      "dist/manifest.json id is not stylistic-obsidian",
    ]);
  });

  it("reports a manifest whose version is not the package version", () => {
    const dist = makeObsidianDist({ manifest: { id: plugin.id, version: "0.0.9" } });
    expect(moduleContractProblems(dist, plugin, VERSION)).toEqual([
      "dist/manifest.json version is not 0.1.0-beta.1",
    ]);
  });

  it("reports a missing main.js and a missing styles.css", () => {
    expect(moduleContractProblems(makeObsidianDist({ files: [] }), plugin, VERSION)).toEqual([
      "dist/main.js is missing",
      "dist/styles.css is missing",
    ]);
  });
});

describe("pluginRoot", () => {
  it("resolves a plugin folder of this repository", () => {
    expect(pluginRoot("plugins/word")).toBe(resolve(import.meta.dirname, "../../plugins/word"));
  });

  it.each(["", "plugins", "plugins/../tools/release", "../elsewhere", "C:/elsewhere/plugins/word"])(
    "refuses %j, which is not a folder under plugins/",
    (plugin) => {
      expect(() => pluginRoot(plugin)).toThrow("--plugin must name a folder under plugins/");
    }
  );
});
