import { describe, expect, it } from "vitest";
import { HubApplyFailureDiagnosticsAdapter } from "../HubApplyFailureDiagnosticsAdapter";
import {
  BASE_URL,
  TOKEN,
  createFakeHub,
  problemReply,
} from "../../__tests__/HubTransportTestHelper";
import type { FakeHub, Reply } from "../../__tests__/HubTransportTestHelper";

/** Apply-failure report posted by the tests. */
const REPORT = {
  suggestionId: "0123456789abcdef",
  documentId: "8f14e45f-ceea-467a-a866-051b5c2b1b1a",
  reason: "not-found" as const,
  stage: "context" as const,
  message: "Anchor no encontrado en el contexto",
};

describe("HubApplyFailureDiagnosticsAdapter", () => {
  let fake: FakeHub;

  /** Builds the adapter over a hub whose transport answers `replies` in order. */
  function makeAdapter(
    replies: Reply[],
    runtimeInfo: ConstructorParameters<typeof HubApplyFailureDiagnosticsAdapter>[1] = {
      addinVersion: "1.2.0",
      readHost: () => ({ platform: "PC", version: "16.0.19127" }),
    }
  ): HubApplyFailureDiagnosticsAdapter {
    fake = createFakeHub(replies);
    return new HubApplyFailureDiagnosticsAdapter(fake.hub, runtimeInfo);
  }

  function sentBody(): unknown {
    return JSON.parse(fake.requests[0].body as string);
  }

  it("posts the failure, the add-in version and the Word host to /diagnostics/apply-failures", async () => {
    await makeAdapter([{ status: 202, body: "" }]).reportApplyFailure(REPORT);

    const request = fake.requests[0];
    expect(request.url).toBe(`${BASE_URL}/diagnostics/apply-failures`);
    expect(request.method).toBe("POST");
    expect(request.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(sentBody()).toEqual({
      ...REPORT,
      addinVersion: "1.2.0",
      host: { platform: "PC", version: "16.0.19127" },
    });
  });

  it("sends the earlier applied ids", async () => {
    await makeAdapter([{ status: 202, body: "" }]).reportApplyFailure({
      ...REPORT,
      appliedBefore: ["1111111111111111", "2222222222222222"],
    });

    expect(sentBody()).toEqual({
      ...REPORT,
      appliedBefore: ["1111111111111111", "2222222222222222"],
      addinVersion: "1.2.0",
      host: { platform: "PC", version: "16.0.19127" },
    });
  });

  it("keeps the most recent 200 applied ids", async () => {
    const ids = Array.from({ length: 250 }, (_unused, index) =>
      index.toString(16).padStart(16, "0")
    );

    await makeAdapter([{ status: 202, body: "" }]).reportApplyFailure({
      ...REPORT,
      appliedBefore: ids,
    });

    expect(sentBody()).toMatchObject({ appliedBefore: ids.slice(50) });
  });

  it("omits an empty list of earlier applied ids", async () => {
    await makeAdapter([{ status: 202, body: "" }]).reportApplyFailure({
      ...REPORT,
      appliedBefore: [],
    });

    expect(sentBody()).not.toHaveProperty("appliedBefore");
  });

  it("truncates every field to the hub's limits and fills blank ones", async () => {
    const adapter = makeAdapter([{ status: 202, body: "" }], {
      addinVersion: "v".repeat(70),
      readHost: () => ({ platform: "p".repeat(70), version: "" }),
    });

    await adapter.reportApplyFailure({
      ...REPORT,
      message: "m".repeat(600),
    });

    expect(sentBody()).toMatchObject({
      message: "m".repeat(500),
      addinVersion: "v".repeat(64),
      host: { platform: "p".repeat(64), version: "unknown" },
    });
  });

  it("sends a blank failure message as unknown so the hub does not reject it", async () => {
    await makeAdapter([{ status: 202, body: "" }]).reportApplyFailure({
      ...REPORT,
      message: "   ",
    });

    expect(sentBody()).toMatchObject({ message: "unknown" });
  });

  it("swallows a 404 from a hub that lacks the route", async () => {
    const adapter = makeAdapter([problemReply(404, "not_found", "No such route")]);

    await expect(adapter.reportApplyFailure(REPORT)).resolves.toBeUndefined();
    expect(fake.requests).toHaveLength(1);
  });

  it("swallows network failures", async () => {
    const adapter = makeAdapter([new TypeError("Failed to fetch")]);

    await expect(adapter.reportApplyFailure(REPORT)).resolves.toBeUndefined();
  });

  it("still reports when the Word host cannot be read", async () => {
    const adapter = makeAdapter([{ status: 202, body: "" }], {
      addinVersion: "1.2.0",
      readHost: () => {
        throw new Error("Office.context is not ready");
      },
    });

    await expect(adapter.reportApplyFailure(REPORT)).resolves.toBeUndefined();
    expect(sentBody()).toMatchObject({ host: { platform: "unknown", version: "unknown" } });
  });
});
