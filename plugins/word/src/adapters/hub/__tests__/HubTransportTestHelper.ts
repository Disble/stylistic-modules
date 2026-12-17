import { createHub } from "@stylistic/hub-client";
import type { HttpRequest, HttpResponse, Hub } from "@stylistic/hub-client";

/** Hub API v1 base URL the adapters under test target. */
export const BASE_URL = "https://localhost:3000/api/v1";

/** Bearer token the fake hub sends. */
export const TOKEN = "hub-token";

/** What the fake transport answers to one request: a response, or a failure to reach the hub. */
export type Reply = HttpResponse | Error;

/** A hub client over a scripted transport, with what it sent and waited recorded. */
export type FakeHub = {
  hub: Hub;
  /** Every request the client sent, in order. */
  requests: HttpRequest[];
  /** Every pause the client took between attempts, in milliseconds. */
  waits: number[];
};

/** Builds a JSON hub response with the given status and body. */
export function jsonReply(status: number, body: unknown): HttpResponse {
  return { status, body: JSON.stringify(body) };
}

/** Builds an RFC 9457 problem response like the hub's refusals. */
export function problemReply(status: number, code: string, detail: string): HttpResponse {
  return jsonReply(status, { type: "about:blank", title: code, status, detail, code });
}

/**
 * Builds the shared hub client over a transport that answers `replies` in order.
 * The pauses between attempts are recorded instead of slept.
 */
export function createFakeHub(replies: Reply[]): FakeHub {
  const requests: HttpRequest[] = [];
  const waits: number[] = [];
  const queue = [...replies];

  return {
    requests,
    waits,
    hub: createHub({
      baseUrl: BASE_URL,
      token: TOKEN,
      request: async (request) => {
        requests.push(request);
        const next = queue.shift();
        if (next === undefined) {
          throw new Error("The fake transport has no reply left.");
        }
        if (next instanceof Error) {
          throw next;
        }
        return next;
      },
      wait: async (ms) => {
        waits.push(ms);
      },
    }),
  };
}
