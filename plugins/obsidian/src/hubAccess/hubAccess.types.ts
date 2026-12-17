import type { HttpRequest, HttpResponse } from '@stylistic/hub-client'

/** Sends one HTTP request to the hub and returns its status and body. */
export type RequestFn = (request: HttpRequest) => Promise<HttpResponse>
