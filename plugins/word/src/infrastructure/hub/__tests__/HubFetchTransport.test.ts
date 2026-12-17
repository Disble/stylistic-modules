/* global RequestInit */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFetchRequest } from "../HubFetchTransport";

/** Fetch stub shape that records each request the transport makes. */
type FetchMock = ReturnType<typeof vi.fn> & typeof fetch;

describe("createFetchRequest", () => {
  let fetchImpl: FetchMock;
  let log: ReturnType<typeof vi.spyOn>;
  let errorLog: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchImpl = vi.fn() as unknown as FetchMock;
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends the method, address, headers and body through fetch and gives back status and text", async () => {
    fetchImpl.mockResolvedValueOnce(
      new Response('{"ok":true}', { status: 202, statusText: "Accepted" })
    );

    const response = await createFetchRequest(fetchImpl)({
      method: "POST",
      url: "https://localhost:3000/api/v1/feedback",
      headers: { Authorization: "Bearer hub-token", "Content-Type": "application/json" },
      body: '{"a":1}',
    });

    expect(response).toEqual({ status: 202, body: '{"ok":true}' });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://localhost:3000/api/v1/feedback");
    expect(init).toEqual({
      method: "POST",
      headers: { Authorization: "Bearer hub-token", "Content-Type": "application/json" },
      body: '{"a":1}',
    });
  });

  it("sends no body for a request that has none", async () => {
    fetchImpl.mockResolvedValueOnce(new Response("{}", { status: 200 }));

    await createFetchRequest(fetchImpl)({ method: "GET", url: "https://h/status", headers: {} });

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(init.body).toBeUndefined();
  });

  it("logs the request before it goes and the answer after it comes", async () => {
    fetchImpl.mockResolvedValueOnce(new Response("{}", { status: 200, statusText: "OK" }));

    await createFetchRequest(fetchImpl)({ method: "GET", url: "https://h/status", headers: {} });

    expect(log.mock.calls).toEqual([
      ["🌐 [HubTransport] GET https://h/status"],
      ["🌐 [HubTransport] GET https://h/status → 200 OK"],
    ]);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("never logs the request headers, so the bearer token stays out of the console", async () => {
    fetchImpl
      .mockResolvedValueOnce(new Response("{}", { status: 200, statusText: "OK" }))
      .mockResolvedValueOnce(new Response('{"detail":"No"}', { status: 409 }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const request = createFetchRequest(fetchImpl);
    const signed = {
      method: "GET" as const,
      url: "https://h/status",
      headers: { Authorization: "Bearer SECRET" },
    };

    await request(signed);
    await request(signed);
    await request(signed).catch(() => undefined);

    const logged = JSON.stringify(
      [...log.mock.calls, ...errorLog.mock.calls].map((call) => call.map(String))
    );
    expect(logged).not.toContain("SECRET");
  });

  it("hands a refusal to the caller and logs its status and body", async () => {
    fetchImpl.mockResolvedValueOnce(
      new Response('{"detail":"No model"}', { status: 409, statusText: "Conflict" })
    );

    const response = await createFetchRequest(fetchImpl)({
      method: "POST",
      url: "https://h/x",
      headers: {},
    });

    expect(response).toEqual({ status: 409, body: '{"detail":"No model"}' });
    expect(errorLog).toHaveBeenCalledWith(
      "🔴 [HubTransport] POST https://h/x failed with HTTP 409:",
      '{"detail":"No model"}'
    );
  });

  it("logs a failure to reach the hub and throws the same error", async () => {
    const failure = new TypeError("Failed to fetch");
    fetchImpl.mockRejectedValueOnce(failure);

    const sent = createFetchRequest(fetchImpl)({
      method: "GET",
      url: "https://h/status",
      headers: {},
    });

    await expect(sent).rejects.toBe(failure);
    expect(errorLog).toHaveBeenCalledWith(
      "🔴 [HubTransport] GET https://h/status threw before reaching server: Failed to fetch"
    );
  });

  it("uses the global fetch when none is given", async () => {
    const globalFetch = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", globalFetch);

    await createFetchRequest()({ method: "GET", url: "https://h/status", headers: {} });

    expect(globalFetch).toHaveBeenCalledOnce();
  });
});
