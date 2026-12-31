// TypeScript lowers the source to ES5, esbuild only joins the files: esbuild cannot lower to ES5 itself.
// The bundle is then parsed as ES5, so anything Internet Explorer 11 cannot read fails the build here.
import { $ } from 'bun'
import { parse } from 'acorn'
import { build } from 'esbuild'
import postcss from 'postcss'
import customProperties from 'postcss-custom-properties'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { LOWERED, LOWERED_PACKAGES, RELEASED_DISPLAY_NAME } from './build.constants'

/** Bundles each entry as one ES5 script and fails the build when IE11 could not read it. */
export async function bundle(entries: Record<string, string>): Promise<void> {
  for (const [outfile, entry] of Object.entries(entries)) {
    mkdirSync(outfile.slice(0, outfile.lastIndexOf('/')), { recursive: true })
    await build({ entryPoints: [entry], outfile, bundle: true, format: 'iife', target: 'es5', minify: false, alias: LOWERED_PACKAGES })
    parse(readFileSync(outfile, 'utf8'), { ecmaVersion: 5 })
    console.log(`${outfile} is ES5`)
  }
}

/** Copies the page, its styles, the ribbon function file and the icons next to the bundle. */
export function copyStatic(moduleOnly: boolean): void {
  copyFileSync('src/taskpane/taskpane.html', 'dist/taskpane.html')
  copyFileSync('src/commands/commands.html', 'dist/commands.html')
  if (!moduleOnly) {
    copyFileSync('e2e/taskpane.html', 'dist/e2e/taskpane.html')
    copyFileSync('e2e/update.html', 'dist/e2e/update.html')
  }
  mkdirSync('dist/assets', { recursive: true })
  for (const size of [16, 32, 64, 80]) copyFileSync(`assets/icon-${size}.png`, `dist/assets/icon-${size}.png`)
}

/**
 * Joins CSS sources and writes them to `outfile`. Internet Explorer 11 has no custom properties: postcss-custom-properties
 * replaces each use of a name with its value, and the `:root` blocks that named them are dropped, so the shipped file holds
 * plain values only. When a name is given twice, the later block wins.
 */
export async function writeSheet(outfile: string, sources: string[]): Promise<void> {
  const result = await postcss([customProperties({ preserve: false })]).process(sources.join('\n'), { from: undefined })
  result.root.walkDecls(/^--/, (decl) => {
    decl.remove()
  })
  result.root.walkRules(':root', (rule) => {
    rule.remove()
  })
  const css = result.root.toString()
  if (css.includes('var(')) throw new Error(`${outfile} still holds a var(): a token is not defined`)
  writeFileSync(outfile, css)
  console.log(`${outfile} has no var()`)
}

/**
 * Writes `dist/taskpane.css` from the kit styles and the screen styles, and `dist/taskpane-dark.css` from the same
 * sources with the dark colour names after the light ones and the dark drawings last.
 */
export async function writeStyles(): Promise<void> {
  const kit = ['tokens', 'motion', 'button', 'spinner', 'chip', 'notice', 'dialog', 'switch', 'select', 'textarea']
  const sources = kit.map((name) => readFileSync(`src/ui/kit/${name}/${name}.css`, 'utf8'))
  const screen = readFileSync('src/taskpane/taskpane.css', 'utf8')
  await writeSheet('dist/taskpane.css', [...sources, screen])
  const darkTokens = readFileSync('src/ui/kit/tokens/tokens-dark.css', 'utf8')
  const darkArt = readFileSync('src/ui/kit/tokens/art-dark.css', 'utf8')
  await writeSheet('dist/taskpane-dark.css', [sources[0] as string, darkTokens, ...sources.slice(1), screen, darkArt])
}

/** The manifest takes the package version as the four numbers Office wants: x.y.z becomes x.y.z.0 and x.y.z-beta.N becomes x.y.z.N. */
export function manifestVersionOf(version: string): string {
  const parts = /^(\d+\.\d+\.\d+)(?:-beta\.([1-9]\d*))?$/.exec(version)
  if (!parts) throw new Error(`package.json version "${version}" must be x.y.z or x.y.z-beta.N with N >= 1`)
  return `${parts[1]}.${parts[2] ?? '0'}`
}

/**
 * Writes the manifest with the version of the package. The released module is named like the main add-in; a
 * development build keeps the name in `manifest.xml`, which tells the two add-ins apart in Word.
 */
export function writeManifest(moduleOnly: boolean): void {
  const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version
  const manifestVersion = manifestVersionOf(version)
  const versioned = readFileSync('manifest.xml', 'utf8').replace(/<Version>[^<]*<\/Version>/, `<Version>${manifestVersion}</Version>`)
  const manifest = moduleOnly
    ? versioned.replace(/<DisplayName DefaultValue="[^"]*"\/>/, `<DisplayName DefaultValue="${RELEASED_DISPLAY_NAME}"/>`)
    : versioned
  writeFileSync('dist/manifest.xml', manifest)
  console.log(`dist/manifest.xml is version ${manifestVersion}`)
}

/** Builds the pane into `dist/`; `--module` builds only what ships in the signed module, without the in-Word test pages. */
export async function main(): Promise<void> {
  const moduleOnly = process.argv.includes('--module')
  const pane = { 'dist/taskpane.js': `${LOWERED}/src/taskpane/taskpane.js` }
  const entries = moduleOnly ? pane : { ...pane, 'dist/e2e/e2e.js': `${LOWERED}/e2e/e2e.js`, 'dist/e2e/update.js': `${LOWERED}/e2e/update.js` }
  rmSync('.build', { recursive: true, force: true })
  rmSync('dist', { recursive: true, force: true })
  await $`bunx tsc --noEmit false --outDir .build --rootDir ../..`
  await bundle(entries)
  copyStatic(moduleOnly)
  await writeStyles()
  writeManifest(moduleOnly)
}

await main()
