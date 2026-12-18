import { PREFERENCES_FILE } from './store.constants'
import type { FileIO } from './store.types'

/** The preferences file as an object; a missing or damaged file reads as empty. */
export async function readPreferences(io: FileIO): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse((await io.read(PREFERENCES_FILE)) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Writes the preferences file with `change` applied to what it holds, so one preference does not erase another. */
export async function changePreferences(io: FileIO, change: Record<string, unknown>): Promise<void> {
  await io.write(PREFERENCES_FILE, JSON.stringify({ ...(await readPreferences(io)), ...change }))
}
