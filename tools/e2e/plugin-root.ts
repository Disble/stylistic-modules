import { statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

export const PLUGIN_ROOT_ENV = 'STYLISTIC_E2E_PLUGIN_ROOT'

export type PluginName = 'obsidian' | 'word'

const isDirectory = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false
const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false

export function pluginDirectory(name: PluginName, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env[PLUGIN_ROOT_ENV]
  if (configured === undefined) return resolve('../../plugins', name)
  if (!configured || !isAbsolute(configured)) {
    throw Error(`${PLUGIN_ROOT_ENV} must be an absolute path to a stylistic-modules checkout; got ${JSON.stringify(configured)}`)
  }
  const root = resolve(configured)
  if (!isDirectory(root)) throw Error(`${PLUGIN_ROOT_ENV}: checkout not found: ${root}`)
  const dir = join(root, 'plugins', name)
  if (!isDirectory(dir)) throw Error(`${PLUGIN_ROOT_ENV}: plugin not found: ${dir}`)
  if (!isFile(join(dir, 'package.json'))) throw Error(`${PLUGIN_ROOT_ENV}: plugin package.json not found: ${dir}`)
  if (!isDirectory(join(dir, 'node_modules'))) throw Error(`${PLUGIN_ROOT_ENV}: dependencies not installed in ${dir}`)
  if (name === 'word' && !isFile(join(dir, 'tsconfig.json'))) throw Error(`${PLUGIN_ROOT_ENV}: Word tsconfig.json not found: ${dir}`)
  return dir
}
