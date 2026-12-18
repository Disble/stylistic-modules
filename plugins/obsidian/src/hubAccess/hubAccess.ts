import { requestUrl } from 'obsidian'
import type { HttpRequest, HttpResponse } from '@stylistic/hub-client'

/**
 * Sends one request with Obsidian's `requestUrl`, the only transport that reaches the hub from Obsidian: the renderer's
 * `fetch` is blocked by CORS. A refusal comes back as a status and a body. The identity check lives in `hubGuard`.
 */
export async function sendWithObsidian(request: HttpRequest): Promise<HttpResponse> {
  const response = await requestUrl({ url: request.url, method: request.method, headers: request.headers, body: request.body, throw: false })
  return { status: response.status, body: response.text }
}
