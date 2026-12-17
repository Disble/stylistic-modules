import { SWITCH_OFF, SWITCH_DEFAULT } from '@stylistic/core'
import type { KeyValue } from './preferences.types'

/** A stored on/off switch; it is on unless stored as off. */
export function readSwitch(store: KeyValue, key: string): boolean {
  let stored: string | undefined
  try {
    stored = store.get(key)
  } catch {
    stored = undefined
  }
  // Anything but the two words reads as unset, and both switches have the shared default (on).
  return stored === SWITCH_OFF ? false : SWITCH_DEFAULT
}