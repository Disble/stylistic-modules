import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserCorrectionPreferencesError } from "../../../../domain/user-preferences/UserCorrectionPreferencesError";
import { HubUserCorrectionPreferencesAdapter } from "../HubUserCorrectionPreferencesAdapter";
import {
  BASE_URL,
  TOKEN,
  createFakeHub,
  jsonReply,
  problemReply,
} from "../../__tests__/HubTransportTestHelper";
import type { FakeHub, Reply } from "../../__tests__/HubTransportTestHelper";
import type { Hub } from "@stylistic/hub-client";

/** What the hub keeps when the author has no standing instructions. */
const EMPTY_PREFERENCES = { correctionInstructions: null, correctionInstructionsMaxLength: 4000 };

/** The fake hub the current test built, to read what it sent. */
let fake: FakeHub;

/** Builds the adapter over a hub whose transport answers `replies` in order. */
function arrange(...replies: Reply[]): HubUserCorrectionPreferencesAdapter {
  fake = createFakeHub(replies);
  return new HubUserCorrectionPreferencesAdapter(fake.hub);
}

/** Builds the adapter over a hub whose preference reads and saves fail with `failure`. */
function arrangeFailure(failure: unknown): HubUserCorrectionPreferencesAdapter {
  const hub = {
    preferences: vi.fn().mockRejectedValue(failure),
    savePreferences: vi.fn().mockRejectedValue(failure),
  } as unknown as Hub;
  return new HubUserCorrectionPreferencesAdapter(hub);
}

describe("HubUserCorrectionPreferencesAdapter", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("load", () => {
    it("issues a GET against the hub preferences path with the bearer token", async () => {
      const adapter = arrange(jsonReply(200, EMPTY_PREFERENCES));

      await adapter.load();

      expect(fake.requests[0].url).toBe(`${BASE_URL}/preferences`);
      expect(fake.requests[0].method).toBe("GET");
      expect(fake.requests[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });

    it("returns the parsed preferences when present", async () => {
      const adapter = arrange(
        jsonReply(200, {
          correctionInstructions: "Vigilá muletillas.",
          correctionInstructionsMaxLength: 4000,
        })
      );

      await expect(adapter.load()).resolves.toEqual({
        correctionInstructions: "Vigilá muletillas.",
        correctionInstructionsMaxLength: 4000,
      });
    });

    it("translates 401 into an unauthenticated domain error", async () => {
      const adapter = arrange(jsonReply(401, { error: "unauthenticated" }));

      const error = await adapter.load().catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(UserCorrectionPreferencesError);
      expect(error).toMatchObject({ reason: "unauthenticated", message: "HTTP 401" });
    });

    it("translates a network failure into a network domain error", async () => {
      const adapter = arrange(new TypeError("Failed to fetch"));

      await expect(adapter.load()).rejects.toMatchObject({
        reason: "network",
        message: "Failed to fetch",
      });
    });

    it("treats any other error as an unknown reason", async () => {
      await expect(arrangeFailure(new Error("some unexpected")).load()).rejects.toMatchObject({
        reason: "unknown",
        message: "some unexpected",
      });
    });

    it("maps a thrown non-Error value to an unknown reason without detail", async () => {
      await expect(arrangeFailure("just a string").load()).rejects.toMatchObject({
        reason: "unknown",
      });
    });
  });

  describe("save", () => {
    it("issues a PUT carrying the provided correctionInstructions string", async () => {
      const adapter = arrange(
        jsonReply(200, {
          correctionInstructions: "Vigilá subordinadas largas.",
          correctionInstructionsMaxLength: 4000,
        })
      );

      await adapter.save("Vigilá subordinadas largas.");

      expect(fake.requests[0].url).toBe(`${BASE_URL}/preferences`);
      expect(fake.requests[0].method).toBe("PUT");
      expect(fake.requests[0].body).toBe(
        JSON.stringify({ correctionInstructions: "Vigilá subordinadas largas." })
      );
    });

    it("sends null when clearing the stored preferences", async () => {
      const adapter = arrange(jsonReply(200, EMPTY_PREFERENCES));

      await adapter.save(null);

      expect(fake.requests[0].body).toBe(JSON.stringify({ correctionInstructions: null }));
    });

    it("returns the backend's authoritative response (post-trim, post-collapse)", async () => {
      const adapter = arrange(jsonReply(200, EMPTY_PREFERENCES));

      await expect(adapter.save("   ")).resolves.toEqual(EMPTY_PREFERENCES);
    });

    it("translates 400 into invalid-request, carrying the hub's detail", async () => {
      const adapter = arrange(problemReply(400, "validation_failed", "Too long"));

      await expect(adapter.save("x".repeat(4001))).rejects.toMatchObject({
        reason: "invalid-request",
        message: "Too long",
      });
    });

    it("translates 401 into unauthenticated", async () => {
      const adapter = arrange(jsonReply(401, { error: "unauthenticated" }));

      await expect(adapter.save("anything")).rejects.toMatchObject({
        reason: "unauthenticated",
      });
    });

    it("carries the hub's problem detail as the error message of an unknown failure", async () => {
      const adapter = arrange(problemReply(500, "internal_error", "database is locked"));

      await expect(adapter.save("anything")).rejects.toMatchObject({
        reason: "unknown",
        message: "database is locked",
      });
    });

    it("translates a network failure into a network domain error", async () => {
      const adapter = arrange(new TypeError("offline"));

      await expect(adapter.save("anything")).rejects.toMatchObject({ reason: "network" });
    });
  });
});
