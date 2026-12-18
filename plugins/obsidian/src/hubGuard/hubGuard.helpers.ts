import { NONCE_BYTES, PROOF_MESSAGE_PREFIX } from './hubGuard.constants'

/** The token kept in the plugin's stored data (`data.json`); nothing else in it is read, the hub's address least of all. */
export function tokenFrom(data: unknown): string {
  const token = (data as { token?: unknown } | null)?.token
  return typeof token === 'string' ? token.trim() : ''
}

/** Lowercase hex of `bytes`. */
function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A fresh nonce: `NONCE_BYTES` random bytes as lowercase hex. */
export function newNonce(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(NONCE_BYTES)))
}

/** The proof the real hub gives for `nonce`: HMAC-SHA256 keyed with the token's UTF-8 text over "hub-proof:" + nonce, as lowercase hex. */
export async function expectedProof(token: string, nonce: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(PROOF_MESSAGE_PREFIX + nonce))))
}

/** Compares two texts without stopping at the first difference. */
export function sameText(a: string, b: string): boolean {
  let difference = a.length ^ b.length
  for (let index = 0; index < Math.max(a.length, b.length); index++) difference |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0)
  return difference === 0
}

/** The proof an answer carries, or nothing when it is not a 200 with a `proof` text. */
export function proofOf(response: { status: number; body: string }): string | undefined {
  if (response.status !== 200) return undefined
  try {
    const proof = JSON.parse(response.body).proof
    return typeof proof === 'string' ? proof : undefined
  } catch {
    return undefined
  }
}
