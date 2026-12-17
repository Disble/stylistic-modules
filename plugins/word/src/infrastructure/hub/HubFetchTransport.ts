/* global fetch, console, RequestInit */

import type { HttpRequest, HttpResponse } from "@stylistic/hub-client";
import { stringifyUnknownError } from "../errors/UnknownError.helpers";

/**
 * Builds the request function the Word plugin gives the shared hub client: one `fetch` call per
 * request, with the console trail the pane has always left (the request, the answer, the failure).
 *
 * Every answer, refusals included, goes back as a status and the body text; the hub client decides
 * what a refusal means. A failure to reach the hub is logged and thrown as it came.
 *
 * @param fetchImpl - The `fetch` to call; defaults to the global one.
 * @returns A function that sends one request.
 */
export function createFetchRequest(
  fetchImpl: typeof fetch = (input, init) => globalThis.fetch(input, init)
): (request: HttpRequest) => Promise<HttpResponse> {
  return async (request) => {
    const { method, url } = request;
    const init: RequestInit = { method, headers: request.headers };
    if (request.body !== undefined) {
      init.body = request.body;
    }

    console.log(`🌐 [HubTransport] ${method} ${url}`);
    try {
      const response = await fetchImpl(url, init);
      console.log(`🌐 [HubTransport] ${method} ${url} → ${response.status} ${response.statusText}`);
      const body = await response.text();
      if (!response.ok) {
        console.error(
          `🔴 [HubTransport] ${method} ${url} failed with HTTP ${response.status}:`,
          body
        );
      }
      return { status: response.status, body };
    } catch (error) {
      console.error(
        `🔴 [HubTransport] ${method} ${url} threw before reaching server: ${stringifyUnknownError(error)}`
      );
      throw error;
    }
  };
}
