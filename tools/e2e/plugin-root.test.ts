// @ts-nocheck -- Bun test globals are not part of the e2e tsconfig.
import { describe, expect, test } from 'bun:test'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLUGIN_ROOT_ENV, pluginDirectory } from './plugin-root'

const checkout = resolve(fileURLToPath(new URL('../..', import.meta.url)))

describe('pluginDirectory', () => {
  test('keeps the default checkout when the variable is omitted', () => {
    expect(pluginDirectory('obsidian', {})).toBe(resolve('../../plugins/obsidian'))
    expect(pluginDirectory('word', {})).toBe(resolve('../../plugins/word'))
  })

  test('reads plugin code and dependencies from an absolute checkout', () => {
    const env = { [PLUGIN_ROOT_ENV]: checkout }
    expect(pluginDirectory('obsidian', env)).toBe(join(checkout, 'plugins', 'obsidian'))
    expect(pluginDirectory('word', env)).toBe(join(checkout, 'plugins', 'word'))
  })

  test('rejects a relative checkout root', () => {
    expect(() => pluginDirectory('word', { [PLUGIN_ROOT_ENV]: 'some-checkout' }))
      .toThrow(/STYLISTIC_E2E_PLUGIN_ROOT.*absolute/i)
  })

  test('rejects a missing checkout root', () => {
    expect(() => pluginDirectory('word', { [PLUGIN_ROOT_ENV]: join(checkout, 'missing-checkout') }))
      .toThrow(/STYLISTIC_E2E_PLUGIN_ROOT.*not found/i)
  })

  test('rejects a checkout without the requested plugin', () => {
    expect(() => pluginDirectory('word', { [PLUGIN_ROOT_ENV]: join(checkout, 'tools') }))
      .toThrow(/STYLISTIC_E2E_PLUGIN_ROOT.*plugins[\\/]word/i)
  })
})
