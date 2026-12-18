import { readFileSync, writeFileSync } from 'node:fs'

/** Writes dist/manifest.json: the plugin's manifest with the package's version, so the hub release and the manifest never disagree. */
export function writeManifest(): void {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  const manifest = JSON.parse(readFileSync('manifest.json', 'utf8')) as Record<string, unknown>
  writeFileSync('dist/manifest.json', `${JSON.stringify({ ...manifest, version }, null, 2)}\n`)
}
