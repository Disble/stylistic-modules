import tseslint from "typescript-eslint";
// dharness:eslint-import begin — rewritten by `dharness sync`; edits here are lost.
import dharnessPlugin from "dharness-eslint-plugin";
import dharnessLayer from "./.dharness/eslint.config.mjs";
// dharness:eslint-import end

export default [
  // dharness:eslint-layer begin — rewritten by `dharness sync`; edits here are lost.
  ...dharnessLayer({ plugin: dharnessPlugin }),
  // dharness:eslint-layer end
  // A module here is a folder of its own with no index.ts (x/x.ts, x/x.constants.ts, x/x.test.ts): the monorepo convention, as in word-legacy.
  { rules: { "dharness/folder-ownership": "off" } },
  { ignores: ["dist/**", "node_modules/**"] },
  ...tseslint.configs.recommended,
];
