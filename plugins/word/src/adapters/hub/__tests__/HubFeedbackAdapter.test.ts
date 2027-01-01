import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HubFeedbackAdapter } from "../HubFeedbackAdapter";
import { BASE_URL, TOKEN, createFakeHub, jsonReply, problemReply } from "./HubTransportTestHelper";
import type { FakeHub, Reply } from "./HubTransportTestHelper";

describe("HubFeedbackAdapter", () => {
  let fake: FakeHub;
  let adapter: HubFeedbackAdapter;
  let errorLog: ReturnType<typeof vi.spyOn>;

  /** Builds the adapter over a hub whose transport answers `replies` in order. */
  function arrange(...replies: Reply[]): void {
    fake = createFakeHub(replies);
    adapter = new HubFeedbackAdapter(fake.hub);
  }

  beforeEach(() => {
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts the suggestion id, action and comment to /feedback", async () => {
    arrange(jsonReply(202, { id: "f1", status: "pending" }));

    await adapter.sendFeedback({
      suggestionId: "0123456789abcdef",
      action: "reject",
      comment: "No aplica en este registro.",
    });

    const request = fake.requests[0];
    expect(request.url).toBe(`${BASE_URL}/feedback`);
    expect(request.method).toBe("POST");
    expect(request.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(request.body as string)).toEqual({
      suggestionId: "0123456789abcdef",
      action: "reject",
      comment: "No aplica en este registro.",
    });
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("leaves the comment out when there is none", async () => {
    arrange(jsonReply(202, { id: "f1", status: "pending" }));

    await adapter.sendFeedback({ suggestionId: "0123456789abcdef", action: "accept" });

    expect(JSON.parse(fake.requests[0].body as string)).toEqual({
      suggestionId: "0123456789abcdef",
      action: "accept",
    });
  });

  it("swallows hub refusals so feedback never surfaces to the user, and logs the cause", async () => {
    arrange(problemReply(404, "not_found", "No such suggestion"));

    await expect(
      adapter.sendFeedback({ suggestionId: "0123456789abcdef", action: "accept" })
    ).resolves.toBeUndefined();

    expect(errorLog).toHaveBeenCalledWith(
      "[HubFeedbackAdapter] Feedback not sent: No such suggestion"
    );
  });

  it("swallows transport failures and logs the cause", async () => {
    arrange(new TypeError("Failed to fetch"));

    await expect(
      adapter.sendFeedback({ suggestionId: "0123456789abcdef", action: "accept" })
    ).resolves.toBeUndefined();

    expect(errorLog).toHaveBeenCalledWith(
      "[HubFeedbackAdapter] Feedback not sent: Failed to fetch"
    );
  });
});

describe("HubFeedbackAdapter proposal", () => {
  it("forwards the optional proposal and consulted data to feedback", async () => {
    const feedback = vi.fn().mockResolvedValue(undefined);
    const adapter = new HubFeedbackAdapter({
      feedback,
    } as unknown as import("@stylistic/hub-client").Hub);
    const payload = {
      suggestionId: "s1",
      action: "accept" as const,
      proposal: { text: "turquesa", origin: "alternative" as const },
      consulted: true as const,
    };

    await adapter.sendFeedback(payload);
    await adapter.sendFeedback({ suggestionId: "s2", action: "reject", consulted: true });

    expect(feedback).toHaveBeenNthCalledWith(
      1,
      "s1",
      "accept",
      undefined,
      { text: "turquesa", origin: "alternative" },
      true
    );
    expect(feedback).toHaveBeenNthCalledWith(2, "s2", "reject", undefined, undefined, true);
  });
});
