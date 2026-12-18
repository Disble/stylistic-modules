// Bundles the plugin into dist/main.js next to dist/manifest.json and dist/styles.css: the three files Obsidian loads.
import { build } from 'esbuild'
import { builtinModules } from 'node:module'
import { copyFileSync, mkdirSync } from 'node:fs'
import { writeManifest } from './build.helpers'

mkdirSync('dist', { recursive: true })
await build({
  entryPoints: ['src/main/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2020',
  // React reads the mode at run time; the shared pane's React, Fluent and zustand are bundled once (the workspace holds one copy of each).
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  legalComments: 'none',
  // Obsidian provides these at run time; bundling a second copy of CodeMirror would break the editor extension.
  external: ['obsidian', 'electron', '@codemirror/state', '@codemirror/view', '@codemirror/language', '@lezer/common', '@lezer/highlight', '@lezer/lr', ...builtinModules]
})
writeManifest()
copyFileSync('styles.css', 'dist/styles.css')
console.log('dist/main.js, dist/manifest.json and dist/styles.css written')
