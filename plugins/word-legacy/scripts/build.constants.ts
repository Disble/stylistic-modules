import { resolve } from 'node:path'

/** Where tsc writes this plugin's lowered files: `.build` mirrors the repository, so shared packages land beside it. */
export const LOWERED = '.build/plugins/word-legacy'

/** The shared packages the bundle holds, each read from its lowered copy instead of its TypeScript source. */
export const LOWERED_PACKAGES = {
  '@stylistic/core': resolve('.build/packages/core/src/index.js'),
  '@stylistic/design': resolve('.build/packages/design/src/index.js'),
  '@stylistic/hub-client': resolve('.build/packages/hub-client/src/index.js')
}

/** The name Word shows for the released add-in, the same as the main add-in's. */
export const RELEASED_DISPLAY_NAME = 'Stylistic'
