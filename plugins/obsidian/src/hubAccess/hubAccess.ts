import { requestUrl } from 'obsidian'
import { createHub } from '@stylistic/hub-client'
import type { HttpRequest, HttpResponse, Hub } from '@stylistic/hub-client'
import { HUB_BASE_URL } from './hubAccess.constants'
import type { RequestFn } from './hubAccess.types'

/**
 * Sends one request with Obsidian's `requestUrl`, the only transport that reaches the hub from Obsidian: the renderer's
 * `fetch` is blocked by CORS and Node's `https` rejects the hub's certificate. A refusal comes back as a status and a body.
 */
export async function sendWithObsidian(request: HttpRequest): Promise<HttpResponse> {
  const response = await requestUrl({ url: request.url, method: request.method, headers: request.headers, body: request.body, throw: false })
  return { status: response.status, body: response.text }
}

/** The hub client that sends its requests through `request` with the author's token. */
export function hubFor(token: string, request: RequestFn): Hub {
  return createHub({ baseUrl: HUB_BASE_URL, token, request })
}
