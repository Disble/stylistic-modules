/** The id this module is known by to the hub; the hub looks the module's token up by it. */
export const MODULE_ID = 'stylistic-obsidian'

/** The route that proves the hub's identity; served only on the local plain-HTTP access, without a token. */
export const PROOF_PATH = '/hub-proof'

/** How many random bytes make a nonce (64 lowercase hex characters). */
export const NONCE_BYTES = 32

/** What the hub puts before the nonce in the message it signs. */
export const PROOF_MESSAGE_PREFIX = 'hub-proof:'
