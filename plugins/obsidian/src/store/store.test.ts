import { describe, expect, it } from 'vitest'
import { ANALYSIS_PROFILE_STORAGE_KEY, APPLY_FAILURE_REPORTING_STORAGE_KEY, DEFAULT_PROFILE, PROFILES, SWITCH_OFF } from '@stylistic/core'
import { createStore } from './store'
import type { FileIO } from './store.types'

/** Files kept in memory. */
function memory(files: Record<string, string> = {}): FileIO & { files: Record<string, string> } {
  return { files, read: async (name) => files[name], write: async (name, text) => void (files[name] = text) }
}

describe('store profile', () => {
  it('reads the saved profile and falls back to the default when there is none, it is unknown or the file is damaged', async () => {
    const other = PROFILES.find((profile) => profile.id !== DEFAULT_PROFILE)!.id
    const saved = createStore(memory({ 'preferences.json': JSON.stringify({ [ANALYSIS_PROFILE_STORAGE_KEY]: other }) }))
    const unknown = createStore(memory({ 'preferences.json': JSON.stringify({ [ANALYSIS_PROFILE_STORAGE_KEY]: 'nope' }) }))
    expect(await saved.loadProfile()).toBe(other)
    expect(await unknown.loadProfile()).toBe(DEFAULT_PROFILE)
    expect(await createStore(memory()).loadProfile()).toBe(DEFAULT_PROFILE)
    expect(await createStore(memory({ 'preferences.json': '{' })).loadProfile()).toBe(DEFAULT_PROFILE)
  })

  it('keeps the profile it saves', async () => {
    const io = memory()
    const other = PROFILES.find((profile) => profile.id !== DEFAULT_PROFILE)!.id
    await createStore(io).saveProfile(other)
    expect(await createStore(io).loadProfile()).toBe(other)
  })
})

describe('store review', () => {
  it('keeps the review of each note apart', async () => {
    const store = createStore(memory())
    await Promise.all([store.saveReview('a.md', { documentId: '1', cards: [] }), store.saveReview('b.md', { documentId: '2', cards: [] })])
    expect((await store.loadReview('a.md'))?.documentId).toBe('1')
    expect((await store.loadReview('b.md'))?.documentId).toBe('2')
    expect(await store.loadReview('c.md')).toBeUndefined()
  })

  it('moves the review of a renamed note to its new path, after the saves that came before', async () => {
    const store = createStore(memory())
    void store.saveReview('a.md', { documentId: '1', cards: [] })
    await store.moveReview('a.md', 'b.md')
    expect(await store.loadReview('a.md')).toBeUndefined()
    expect((await store.loadReview('b.md'))?.documentId).toBe('1')
  })
})

describe('store failure reporting', () => {
  it('is on until the author turns it off, and a damaged file leaves it on', async () => {
    expect(await createStore(memory()).loadReportFailures()).toBe(true)
    expect(await createStore(memory({ 'preferences.json': '{' })).loadReportFailures()).toBe(true)
    const off = memory({ 'preferences.json': JSON.stringify({ [APPLY_FAILURE_REPORTING_STORAGE_KEY]: SWITCH_OFF }) })
    expect(await createStore(off).loadReportFailures()).toBe(false)
  })

  it('keeps the choice it saves without losing the profile, and the profile it saves without losing the choice', async () => {
    const io = memory()
    const store = createStore(io)
    const other = PROFILES.find((profile) => profile.id !== DEFAULT_PROFILE)!.id
    await store.saveProfile(other)
    await store.saveReportFailures(false)
    expect(await createStore(io).loadReportFailures()).toBe(false)
    expect(await createStore(io).loadProfile()).toBe(other)
    await store.saveProfile(DEFAULT_PROFILE)
    expect(await createStore(io).loadReportFailures()).toBe(false)
  })
})
