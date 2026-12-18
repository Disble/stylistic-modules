/** Where the hub listens for modules on this machine: plain HTTP on the loopback address, written as the literal address (never `localhost`). A constant on purpose: no file in the vault can change it. */
export const HUB_ORIGIN = 'http://127.0.0.1:41732'

/** The hub's origin with the path of its API v1. */
export const HUB_BASE_URL = `${HUB_ORIGIN}/api/v1`

/** Said when `data.json` has no token. */
export const MISSING_TOKEN_MESSAGE = 'Falta el token de Stylistic Hub. Instala el módulo desde el hub para conectarlo.'
