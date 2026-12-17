import { requestUrl } from 'obsidian'
import { createHub } from '@stylistic/hub-client'
import type { HttpRequest, HttpResponse, Hub } from '@stylistic/hub-client'
import { HUB_BASE_URL } from './hubAccess.constants'

export type RequestFn = (request: HttpRequest) => Promise<HttpResponse>

/**
 * Sends one request with Obsidian's `requestUrl`, the only transport that reaches the hub from Obsidian: the renderer's
 * `fetch` is blocked by CORS and Node's `https` rejects the hub's certificate. A refusal comes back as a status and a body.
 */
export const sendWithObsidian: RequestFn = async (request) => {
  const response = await requestUrl({ url: request.url, method: request.method, headers: request.headers, body: request.body, throw: false })
  return { status: response.status, body: response.text }
}

export function hubFor(token: string, request: RequestFn): Hub {
  return createHub({ baseUrl: HUB_BASE_URL, token, request })
}
