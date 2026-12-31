import { createHub } from '@stylistic/hub-client'
import type { HttpRequest, HttpResponse, Hub } from '@stylistic/hub-client'
import { HUB_BASE_URL, HUB_ORIGIN } from '../hubAccess/hubAccess.constants'
import type { RequestFn } from '../hubAccess/hubAccess.types'
import { MODULE_ID, PROOF_PATH } from './hubGuard.constants'
import { HubNotProven } from '../hubNotProven/hubNotProven'
import { expectedProof, newNonce, proofOf, sameText } from './hubGuard.helpers'
import type { HubAccess } from './hubGuard.types'

/**
 * The single place every hub request passes through. Before a request carries the token, the hub must prove it knows
 * it: it signs a fresh nonce with the token. The proof is checked at the first request for a token and again before
 * every request that sends text (it has a body). A wrong, missing or failed proof sends nothing else.
 */
export function createHubAccess(send: RequestFn): HubAccess {
  /** The token whose proof was last accepted. */
  let proven: string | undefined

  async function prove(token: string): Promise<void> {
    proven = undefined
    const nonce = newNonce()
    const url = `${HUB_ORIGIN}${PROOF_PATH}?module=${MODULE_ID}&nonce=${nonce}`
    const response = await send({ method: 'GET', url, headers: { Accept: 'application/json' } })
    if (response.status === 0) throw Object.assign(new Error('sin respuesta'), { status: 0 })
    const answer = proofOf(response)
    if (answer === undefined || !sameText(answer, await expectedProof(token, nonce))) throw new HubNotProven()
    proven = token
  }

  return {
    hubFor(token: string): Hub {
      const guarded = async (request: HttpRequest): Promise<HttpResponse> => {
        if (proven !== token || request.body !== undefined) await prove(token)
        return send(request)
      }
      return createHub({ baseUrl: HUB_BASE_URL, token, request: guarded })
    }
  }
}
