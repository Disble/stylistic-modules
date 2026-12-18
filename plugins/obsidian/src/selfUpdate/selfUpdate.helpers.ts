import { UPDATE_FILES } from './selfUpdate.constants'

/** Whether `path` is one of the files an update rewrites in the plugin's folder `dir`. */
export function isUpdateFile(path: string, dir: string): boolean {
  return UPDATE_FILES.some((name) => path === `${dir}/${name}`)
}

/** The `version` of a manifest's text, or undefined when the text is not a manifest (a file caught half written). */
export function versionOf(text: string): string | undefined {
  try {
    const { version } = JSON.parse(text) as { version?: unknown }
    return typeof version === 'string' ? version : undefined
  } catch {
    return undefined
  }
}
