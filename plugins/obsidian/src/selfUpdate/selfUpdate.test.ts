import { describe, expect, it } from 'vitest'
import { createSelfUpdate } from './selfUpdate'
import { SETTLE_MS } from './selfUpdate.constants'
import { versionOf } from './selfUpdate.helpers'
import type { SelfUpdatePorts } from './selfUpdate.types'

/** The plugin's folder in the test vault. */
const DIR = '.obsidian/plugins/stylistic-obsidian'

/** A self-update over fakes: a clock the test moves, the version on disk, the session's busy flag and a count of reloads. */
function setup(over: Partial<SelfUpdatePorts> = {}) {
  const state = { disk: '1.0.0' as string | undefined, busy: false, reloads: 0, now: 0 }
  const timers: { at: number; run: () => void; live: boolean }[] = []
  const listeners = new Set<() => void>()
  const update = createSelfUpdate({
    dir: DIR,
    version: '1.0.0',
    diskVersion: async () => state.disk,
    reload: async () => void state.reloads++,
    busy: () => state.busy,
    subscribe: (listener) => (listeners.add(listener), () => void listeners.delete(listener)),
    later: (run, ms) => {
      const timer = { at: state.now + ms, run, live: true }
      timers.push(timer)
      return () => void (timer.live = false)
    },
    ...over
  })
  return {
    state,
    update,
    /** Moves the clock and lets what is due run, with its promises settled. */
    async advance(ms: number) {
      state.now += ms
      for (const timer of timers.filter((t) => t.live && t.at <= state.now)) { timer.live = false; timer.run() }
      await new Promise((resolve) => setTimeout(resolve, 0))
    },
    /** The session stops or starts being busy and tells it. */
    async setBusy(busy: boolean) {
      state.busy = busy
      listeners.forEach((listener) => listener())
      await new Promise((resolve) => setTimeout(resolve, 0))
    },
    listeners
  }
}

/** The three writes of an update, close together. */
function writeUpdate(update: { changed(path: string): void }) {
  for (const name of ['manifest.json', 'main.js', 'styles.css']) update.changed(`${DIR}/${name}`)
}

describe('self update', () => {
  it('reloads once when the files settle holding another version', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    writeUpdate(t.update)
    await t.advance(SETTLE_MS)
    expect(t.state.reloads).toBe(1)
  })

  it('waits until the writes stop: each change restarts the wait', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    t.update.changed(`${DIR}/manifest.json`)
    await t.advance(SETTLE_MS - 1)
    t.update.changed(`${DIR}/main.js`)
    await t.advance(SETTLE_MS - 1)
    expect(t.state.reloads).toBe(0)
    await t.advance(1)
    expect(t.state.reloads).toBe(1)
  })

  it('does not reload when the version on disk is the one running', async () => {
    const t = setup()
    writeUpdate(t.update)
    await t.advance(SETTLE_MS)
    expect(t.state.reloads).toBe(0)
  })

  it('does not reload when the manifest cannot be read', async () => {
    const t = setup()
    t.state.disk = undefined
    writeUpdate(t.update)
    await t.advance(SETTLE_MS)
    expect(t.state.reloads).toBe(0)
  })

  it('ignores data.json, reviews.json, other folders and the folder itself', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    for (const path of [`${DIR}/data.json`, `${DIR}/reviews.json`, '.obsidian/plugins/other/manifest.json', DIR, '.obsidian']) t.update.changed(path)
    await t.advance(SETTLE_MS * 2)
    expect(t.state.reloads).toBe(0)
  })

  it('while an analysis runs, reloads when it stops and not before', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    t.state.busy = true
    writeUpdate(t.update)
    await t.advance(SETTLE_MS)
    await t.setBusy(true)
    expect(t.state.reloads).toBe(0)
    await t.setBusy(false)
    expect(t.state.reloads).toBe(1)
    await t.setBusy(false)
    expect(t.state.reloads).toBe(1)
    expect(t.listeners.size).toBe(0)
  })

  it('does not reload after stop', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    t.state.busy = true
    writeUpdate(t.update)
    await t.advance(SETTLE_MS)
    t.update.stop()
    await t.setBusy(false)
    expect(t.state.reloads).toBe(0)
    expect(t.listeners.size).toBe(0)
  })

  it('does not reload from a wait that stop cancelled', async () => {
    const t = setup()
    t.state.disk = '2.0.0'
    writeUpdate(t.update)
    t.update.stop()
    await t.advance(SETTLE_MS)
    expect(t.state.reloads).toBe(0)
  })
})

describe('versionOf', () => {
  it('reads the version of a manifest', () => expect(versionOf('{"id":"a","version":"1.2.3"}')).toBe('1.2.3'))
  it('says nothing of a half-written file or a manifest without a version', () => {
    expect(versionOf('{"id":"a","ver')).toBeUndefined()
    expect(versionOf('{"id":"a"}')).toBeUndefined()
  })
})
