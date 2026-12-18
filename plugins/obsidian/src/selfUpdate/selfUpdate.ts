import { SETTLE_MS } from './selfUpdate.constants'
import { isUpdateFile } from './selfUpdate.helpers'
import type { SelfUpdate, SelfUpdatePorts } from './selfUpdate.types'

/**
 * Makes an update the hub writes into the plugin's folder take effect without the author doing anything: once the files
 * stop changing, a manifest holding another version reloads the plugin, after the analysis in progress, if any.
 */
export function createSelfUpdate(ports: SelfUpdatePorts): SelfUpdate {
  let cancelWait: (() => void) | undefined
  let stopListening: (() => void) | undefined

  const reload = (): void => {
    stopListening?.()
    stopListening = undefined
    void ports.reload()
  }

  const check = async (): Promise<void> => {
    const version = await ports.diskVersion()
    if (version === undefined || version === ports.version || stopListening) return
    if (!ports.busy()) return reload()
    stopListening = ports.subscribe(() => !ports.busy() && reload())
  }

  return {
    changed(path) {
      if (!isUpdateFile(path, ports.dir)) return
      cancelWait?.()
      cancelWait = ports.later(() => void check(), SETTLE_MS)
    },
    stop() {
      cancelWait?.()
      stopListening?.()
      stopListening = undefined
      cancelWait = undefined
    }
  }
}
