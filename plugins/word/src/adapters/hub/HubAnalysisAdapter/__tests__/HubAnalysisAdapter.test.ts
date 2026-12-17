import { describe, expect, it } from "vitest";
import { AnalysisRequestError } from "../../../../domain/analysis/AnalysisRequestError";
import type { AnalysisRequest } from "../../../../domain/analysis/Analysis.types";
import { HubAnalysisAdapter } from "../HubAnalysisAdapter";
import {
  BASE_URL,
  TOKEN,
  createFakeHub,
  jsonReply,
  problemReply,
} from "../../__tests__/HubTransportTestHelper";
import type { FakeHub, Reply } from "../../__tests__/HubTransportTestHelper";

/** Document identifier used in every request and route. */
const DOCUMENT_UUID = "11111111-1111-4111-8111-111111111111";

/** Builds a hub analysis resource, with fields overridable per test. */
function hubAnalysis(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "8e0f8a52-6c1f-4a7e-9d43-1b6b1f1d2c3a",
    documentId: DOCUMENT_UUID,
    status: "completed",
    chunks: [
      {
        id: "0",
        status: "completed",
        dropped: 1,
        suggestions: [
          {
            id: "0123456789abcdef",
            context: "Era una vez un texto.",
            anchor: "texto",
            justification: "Más preciso.",
            category: "lexico",
            severity: "low",
            type: "track-change",
            suggestedText: "relato",
          },
          {
            id: "fedcba9876543210",
            context: "Era una vez un texto.",
            anchor: "Era una vez",
            justification: "Fórmula gastada.",
            category: "estilo",
            severity: "medium",
            type: "comment-only",
          },
        ],
      },
      {
        id: "1",
        status: "failed",
        dropped: 0,
        suggestions: [],
        error: "The model request failed: 400 MissingSessionID",
      },
    ],
    progress: null,
    profile: "pending",
    createdAt: "2026-10-17T19:54:00.000Z",
    ...overrides,
  };
}

/** Builds a one-chunk analysis request for the test document. */
function makeRequest(): AnalysisRequest {
  return {
    documentUuid: DOCUMENT_UUID,
    genre: "narrativa-literaria",
    chunks: [
      { text: "Era una vez un texto.", index: 0, total: 2, startOffset: 0 },
      { text: "Segundo fragmento.", index: 1, total: 2, startOffset: 23 },
    ],
  };
}

describe("HubAnalysisAdapter", () => {
  let fake: FakeHub;
  let adapter: HubAnalysisAdapter;

  /** Builds the adapter over a hub whose transport answers `replies` in order. */
  function arrange(...replies: Reply[]): void {
    fake = createFakeHub(replies);
    adapter = new HubAnalysisAdapter(fake.hub);
  }

  function lastCall(): { url: string; method: string; body: unknown } {
    const request = fake.requests[fake.requests.length - 1];
    return {
      url: request.url,
      method: request.method,
      body: request.body === undefined ? undefined : JSON.parse(request.body),
    };
  }

  describe("getReadiness", () => {
    it("reports ready when the hub can analyze", async () => {
      arrange(jsonReply(200, { version: "0.0.1", analysis: { ready: true } }));

      await expect(adapter.getReadiness()).resolves.toEqual({ ready: true });
      expect(lastCall().url).toBe(`${BASE_URL}/status`);
      expect(lastCall().method).toBe("GET");
      expect(fake.requests[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });

    it("passes on the hub's reason when it cannot analyze", async () => {
      arrange(
        jsonReply(200, {
          version: "0.0.1",
          analysis: { ready: false, reason: "Choose a provider and a model in the hub." },
        })
      );

      await expect(adapter.getReadiness()).resolves.toEqual({
        ready: false,
        reason: "Choose a provider and a model in the hub.",
      });
    });

    it("reports not ready with the problem detail when the hub refuses", async () => {
      arrange(problemReply(401, "unauthorized", "Missing token"));

      await expect(adapter.getReadiness()).resolves.toEqual({
        ready: false,
        reason: "No se pudo conectar con el hub: Missing token",
      });
    });

    it("reports not ready when the hub is unreachable", async () => {
      arrange(new TypeError("Failed to fetch"));

      await expect(adapter.getReadiness()).resolves.toEqual({
        ready: false,
        reason: "No se pudo conectar con el hub: Failed to fetch",
      });
    });
  });

  it("asks for readiness once, without retrying a busy hub", async () => {
    arrange(problemReply(503, "unavailable", "Busy"));

    await expect(adapter.getReadiness()).resolves.toMatchObject({ ready: false });

    expect(fake.requests).toHaveLength(1);
    expect(fake.waits).toEqual([]);
  });

  describe("startAnalysis", () => {
    it("posts every chunk with its index as id and maps the hub analysis", async () => {
      arrange(jsonReply(202, hubAnalysis({ status: "partial" })));

      const snapshot = await adapter.startAnalysis(makeRequest());

      expect(lastCall().url).toBe(`${BASE_URL}/documents/${DOCUMENT_UUID}/analyses`);
      expect(lastCall().method).toBe("POST");
      expect(lastCall().body).toEqual({
        genre: "narrativa-literaria",
        chunks: [
          { id: "0", text: "Era una vez un texto." },
          { id: "1", text: "Segundo fragmento." },
        ],
      });
      expect(snapshot).toEqual({
        analysisId: "8e0f8a52-6c1f-4a7e-9d43-1b6b1f1d2c3a",
        status: "partial",
        progress: null,
        profile: "pending",
        chunks: [
          {
            chunkIndex: 0,
            status: "completed",
            dropped: 1,
            suggestions: [
              {
                id: "0123456789abcdef",
                context: "Era una vez un texto.",
                anchor: "texto",
                justification: "Más preciso.",
                category: "lexico",
                severity: "low",
                type: "track-change",
                suggestedText: "relato",
              },
              {
                id: "fedcba9876543210",
                context: "Era una vez un texto.",
                anchor: "Era una vez",
                justification: "Fórmula gastada.",
                category: "estilo",
                severity: "medium",
                type: "comment-only",
              },
            ],
          },
          {
            chunkIndex: 1,
            status: "failed",
            dropped: 0,
            suggestions: [],
            error: "The model request failed: 400 MissingSessionID",
          },
        ],
      });
    });

    it("sends the document title to a hub that accepts it, after reading the hub's version", async () => {
      arrange(
        jsonReply(200, { version: "1.3.0", analysis: { ready: true } }),
        jsonReply(202, hubAnalysis())
      );

      await adapter.startAnalysis({ ...makeRequest(), documentTitle: "Chapter 3" });

      expect(fake.requests[0].url).toBe(`${BASE_URL}/status`);
      expect(fake.requests[0].method).toBe("GET");
      expect(lastCall().url).toBe(`${BASE_URL}/documents/${DOCUMENT_UUID}/analyses`);
      expect(lastCall().body).toEqual({
        genre: "narrativa-literaria",
        title: "Chapter 3",
        chunks: [
          { id: "0", text: "Era una vez un texto." },
          { id: "1", text: "Segundo fragmento." },
        ],
      });
    });

    it.each([
      ["1.3.0", true],
      ["1.3.1", true],
      ["1.10.0", true],
      ["2.0.0", true],
      ["1.2.1", false],
      ["1.3.0-beta.1", false],
      ["0.9.9", false],
      ["dev", false],
    ])("with a %s hub sends the title: %s", async (version, sendsTitle) => {
      arrange(
        jsonReply(200, { version, analysis: { ready: true } }),
        jsonReply(202, hubAnalysis())
      );

      await adapter.startAnalysis({ ...makeRequest(), documentTitle: "Chapter 3" });

      expect(lastCall().body).toSatisfy((body: object) => "title" in body === sendsTitle);
    });

    it("leaves the title out and still starts the analysis when the hub's version cannot be read", async () => {
      arrange(
        problemReply(500, "internal", "Status unavailable"),
        jsonReply(202, hubAnalysis({ status: "running" }))
      );

      const snapshot = await adapter.startAnalysis({
        ...makeRequest(),
        documentTitle: "Chapter 3",
      });

      expect(lastCall().body).not.toHaveProperty("title");
      expect(snapshot.status).toBe("running");
    });

    it("reads the hub's version once, without retrying it, when it cannot be read", async () => {
      arrange(
        problemReply(500, "internal", "Status unavailable"),
        jsonReply(202, hubAnalysis({ status: "running" }))
      );

      await adapter.startAnalysis({ ...makeRequest(), documentTitle: "Chapter 3" });

      expect(fake.requests.filter((request) => request.url.endsWith("/status"))).toHaveLength(1);
      expect(fake.waits).toEqual([]);
    });

    it("maps the live progress and the profile status the hub reports", async () => {
      arrange(
        jsonReply(
          200,
          hubAnalysis({
            status: "running",
            progress: { pass: "correction", section: "writing" },
            profile: "updated",
          })
        )
      );

      const snapshot = await adapter.getAnalysis("a1");

      expect(snapshot.progress).toEqual({ pass: "correction", section: "writing" });
      expect(snapshot.profile).toBe("updated");
    });

    it("keeps a null progress as null, since no part is running", async () => {
      arrange(jsonReply(200, hubAnalysis({ progress: null })));

      const snapshot = await adapter.getAnalysis("a1");

      expect(snapshot.progress).toBeNull();
    });

    it("turns a progress the hub leaves out into null", async () => {
      const analysis = hubAnalysis();
      delete analysis.progress;
      arrange(jsonReply(200, analysis));

      const snapshot = await adapter.getAnalysis("a1");

      expect(snapshot.progress).toBeNull();
    });

    it("cuts a title longer than the hub accepts to its first 255 characters", async () => {
      arrange(
        jsonReply(200, { version: "1.3.0", analysis: { ready: true } }),
        jsonReply(202, hubAnalysis())
      );

      await adapter.startAnalysis({ ...makeRequest(), documentTitle: "a".repeat(300) });

      expect((lastCall().body as { title: string }).title).toBe("a".repeat(255));
    });

    it("does not read the hub's version when the document has no title", async () => {
      arrange(jsonReply(202, hubAnalysis()));

      await adapter.startAnalysis(makeRequest());

      expect(fake.requests).toHaveLength(1);
      expect(lastCall().body).not.toHaveProperty("title");
    });

    it("throws the problem detail and status when the hub refuses", async () => {
      arrange(problemReply(409, "no_model", "Choose a model in the hub before analyzing."));

      const error = await adapter.startAnalysis(makeRequest()).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AnalysisRequestError);
      expect((error as AnalysisRequestError).message).toBe(
        "Choose a model in the hub before analyzing."
      );
      expect((error as AnalysisRequestError).status).toBe(409);
      expect(fake.requests).toHaveLength(1);
    });

    it("tries again after 1, 2 and 4 seconds when the hub fails, then gives its last refusal", async () => {
      arrange(
        problemReply(503, "unavailable", "Busy 1"),
        problemReply(503, "unavailable", "Busy 2"),
        problemReply(503, "unavailable", "Busy 3"),
        problemReply(503, "unavailable", "Busy 4")
      );

      const error = await adapter.startAnalysis(makeRequest()).catch((caught: unknown) => caught);

      expect(fake.requests).toHaveLength(4);
      expect(fake.waits).toEqual([1000, 2000, 4000]);
      expect(error).toBeInstanceOf(AnalysisRequestError);
      expect((error as AnalysisRequestError).message).toBe("Busy 4");
      expect((error as AnalysisRequestError).status).toBe(503);
    });

    it("starts the analysis after a transient failure", async () => {
      arrange(new TypeError("Failed to fetch"), jsonReply(202, hubAnalysis()));

      const snapshot = await adapter.startAnalysis(makeRequest());

      expect(snapshot.analysisId).toBe("8e0f8a52-6c1f-4a7e-9d43-1b6b1f1d2c3a");
      expect(fake.waits).toEqual([1000]);
    });
  });

  describe("getAnalysis", () => {
    it("reads the analysis by id", async () => {
      arrange(jsonReply(200, hubAnalysis({ status: "running" })));

      const snapshot = await adapter.getAnalysis("8e0f8a52-6c1f-4a7e-9d43-1b6b1f1d2c3a");

      expect(lastCall().url).toBe(`${BASE_URL}/analyses/8e0f8a52-6c1f-4a7e-9d43-1b6b1f1d2c3a`);
      expect(lastCall().method).toBe("GET");
      expect(snapshot.status).toBe("running");
    });

    it("throws a status-less error carrying the cause when the hub stays unreachable", async () => {
      const failure = new TypeError("Failed to fetch");
      arrange(failure, failure, failure, failure);

      const error = await adapter.getAnalysis("a1").catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AnalysisRequestError);
      expect((error as AnalysisRequestError).message).toBe("Failed to fetch");
      expect((error as AnalysisRequestError).status).toBeUndefined();
      expect(fake.requests).toHaveLength(4);
    });

    it("retries a 429 and gives a 404 at once", async () => {
      arrange(problemReply(429, "rate", "Slow down"), jsonReply(200, hubAnalysis()));
      await expect(adapter.getAnalysis("a1")).resolves.toMatchObject({ status: "completed" });
      expect(fake.requests).toHaveLength(2);

      arrange(problemReply(404, "not_found", "No such analysis"));
      const error = await adapter.getAnalysis("a1").catch((caught: unknown) => caught);
      expect((error as AnalysisRequestError).status).toBe(404);
      expect(fake.requests).toHaveLength(1);
    });
  });

  describe("cancelAnalysis", () => {
    it("does not retry a cancel the hub could not serve", async () => {
      arrange(problemReply(503, "unavailable", "Busy"));

      const error = await adapter.cancelAnalysis("a1").catch((caught: unknown) => caught);

      expect((error as AnalysisRequestError).status).toBe(503);
      expect(fake.requests).toHaveLength(1);
      expect(fake.waits).toEqual([]);
    });

    it("cancels the whole analysis", async () => {
      arrange(jsonReply(200, hubAnalysis({ status: "canceled" })));

      await adapter.cancelAnalysis("a1");

      expect(lastCall().url).toBe(`${BASE_URL}/analyses/a1/cancel`);
      expect(lastCall().method).toBe("POST");
      expect(fake.requests[0].body).toBeUndefined();
    });

    it("throws the problem detail and status when the hub refuses, without trying again", async () => {
      arrange(problemReply(404, "not_found", "No such analysis"));

      const error = await adapter.cancelAnalysis("a1").catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AnalysisRequestError);
      expect((error as AnalysisRequestError).message).toBe("No such analysis");
      expect((error as AnalysisRequestError).status).toBe(404);
      expect(fake.requests).toHaveLength(1);
    });

    it("throws a status-less error when the hub is unreachable", async () => {
      arrange(new TypeError("Failed to fetch"));

      const error = await adapter.cancelAnalysis("a1").catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AnalysisRequestError);
      expect((error as AnalysisRequestError).status).toBeUndefined();
      expect(fake.requests).toHaveLength(1);
    });
  });
});
