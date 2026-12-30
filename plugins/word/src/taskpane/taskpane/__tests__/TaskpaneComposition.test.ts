import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A suggestion the wiring passes through untouched; its content is irrelevant here. */
const SUGGESTION: Suggestion = {
  id: "s-1",
  context: "Contexto con texto original.",
  anchor: "texto original",
  suggestedText: "texto sugerido",
  justification: "Mas claro",
  category: "Claridad",
  severity: "medium",
  type: "track-change",
};

/** Doubles of the collaborators whose wiring the composition root is expected to get right. */
const doubles = vi.hoisted(() => ({
  navigateToText: vi.fn(),
  rejectSuggestion: vi.fn(),
  diagnosticsOptions: undefined as
    { addinVersion: string; readHost: () => { platform: string; version: string } } | undefined,
  diagnosticsHub: undefined as Hub | undefined,
  readInquiry: vi.fn(),
}));

vi.mock("../../../adapters/word/WordAdapter", () => ({
  WordAdapter: class {
    navigateToText = doubles.navigateToText;
  },
}));
vi.mock("../../../adapters/word/WordInquirySourceAdapter", () => ({
  WordInquirySourceAdapter: class {
    read(card: unknown) {
      return doubles.readInquiry(card);
    }
  },
}));
vi.mock("../../../adapters/hub/HubApplyFailureDiagnosticsAdapter", () => ({
  HubApplyFailureDiagnosticsAdapter: class {
    constructor(hub: Hub, options: typeof doubles.diagnosticsOptions) {
      doubles.diagnosticsHub = hub;
      doubles.diagnosticsOptions = options;
    }
  },
}));
vi.mock("../../../domain/review/ReviewLedgerRecordingResolver", () => ({
  ReviewLedgerRecordingResolver: class {
    rejectSuggestion = doubles.rejectSuggestion;
  },
}));

import { createTaskpaneComposition } from "../taskpane.helpers";
import type { Hub } from "@stylistic/hub-client";
import type { Suggestion } from "@stylistic/ui";

describe("createTaskpaneComposition", () => {
  beforeEach(() => {
    doubles.navigateToText.mockReset().mockResolvedValue({ status: "navigated" });
    doubles.rejectSuggestion.mockReset().mockResolvedValue({ status: "rejected" });
    doubles.diagnosticsOptions = undefined;
    doubles.diagnosticsHub = undefined;
    doubles.readInquiry.mockReset().mockResolvedValue({ paragraphs: [] });
    (globalThis as { Office?: unknown }).Office = {
      context: { diagnostics: { platform: 3, version: "16.0.1" } },
    };
  });

  afterEach(() => {
    delete (globalThis as { Office?: unknown }).Office;
    delete (globalThis as { __ADDIN_VERSION__?: unknown }).__ADDIN_VERSION__;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Gives the pane the hub's origin and, when `token` is given, the meta tag the hub injects. */
  function servePaneFromHub(token: string | undefined): void {
    vi.stubGlobal("location", { origin: "https://hub.test:41730" });
    vi.stubGlobal("document", {
      querySelector: () => (token === undefined ? null : { getAttribute: () => token }),
    });
  }

  it("builds one hub client against the pane's origin that sends the hub token as a bearer token", async () => {
    servePaneFromHub("pane-token");
    const fetchStub = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ correctionInstructions: null, correctionInstructionsMaxLength: 4000 }),
        {
          status: 200,
        }
      )
    );
    vi.stubGlobal("fetch", fetchStub);
    vi.spyOn(console, "log").mockImplementation(() => {});

    const composition = createTaskpaneComposition();
    await composition.bootstrapRuntime.userCorrectionPreferencesPort.load();

    expect(composition.hubToken).toBe("pane-token");
    const [url, init] = fetchStub.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe("https://hub.test:41730/api/v1/preferences");
    expect(init.headers.Authorization).toBe("Bearer pane-token");
  });

  it("still builds the pane when the hub did not serve it, with no token and requests the hub refuses", async () => {
    servePaneFromHub(undefined);
    const fetchStub = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ detail: "Missing token" }), { status: 401 })
      );
    vi.stubGlobal("fetch", fetchStub);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});

    const composition = createTaskpaneComposition();

    expect(composition.hubToken).toBeUndefined();
    await expect(
      composition.bootstrapRuntime.userCorrectionPreferencesPort.load()
    ).rejects.toMatchObject({ reason: "unauthenticated" });
    expect(doubles.diagnosticsHub).toBeDefined();
    const [, init] = fetchStub.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("reports the add-in version of the build and the Office host that diagnostics run on", () => {
    (globalThis as { __ADDIN_VERSION__?: string }).__ADDIN_VERSION__ = "1.3.1";

    createTaskpaneComposition();

    expect(doubles.diagnosticsOptions?.addinVersion).toBe("1.3.1");
    expect(doubles.diagnosticsOptions?.readHost()).toEqual({ platform: "3", version: "16.0.1" });
  });

  it("reports an unknown add-in version when the build did not inject one", () => {
    createTaskpaneComposition();

    expect(doubles.diagnosticsOptions?.addinVersion).toBe("unknown");
  });

  it("gives the cards a navigation that goes through the Word document port", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();
    const suggestion = SUGGESTION;

    await bootstrapRuntime.cardRendererDeps.navigateToText(suggestion);

    expect(doubles.navigateToText).toHaveBeenCalledWith(suggestion);
  });

  it("gives the cards an inquiry read that goes through the Word inquiry source adapter", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();

    const inquiries = bootstrapRuntime.cardRendererDeps.inquiries as unknown as {
      readInquiry?: (cardId: string, card: unknown) => Promise<unknown>;
    };
    await inquiries.readInquiry?.("s-1", SUGGESTION);

    expect(doubles.readInquiry).toHaveBeenCalledWith(SUGGESTION);
  });

  it("gives the cards the hub's inquiry availability and progress reads", () => {
    const { bootstrapRuntime } = createTaskpaneComposition();

    const inquiries = bootstrapRuntime.cardRendererDeps.inquiries as unknown as {
      inquiryAvailability?: unknown;
      inquiryProgress?: unknown;
    };
    expect(typeof inquiries.inquiryAvailability).toBe("function");
    expect(typeof inquiries.inquiryProgress).toBe("function");
  });

  it("gives the cards a reject that goes through the recording resolver with the comment", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();
    const suggestion = SUGGESTION;

    await bootstrapRuntime.cardRendererDeps.rejectSuggestion(suggestion, "no me gusta");

    expect(doubles.rejectSuggestion).toHaveBeenCalledWith(suggestion, "no me gusta");
  });
});
