import { describe, expect, it, vi } from "vitest";
import type { ISuggestionUpdatePort } from "../../../ports";
import { SuggestionUpdateWorkflow } from "../SuggestionUpdateWorkflow";
import type { SuggestionUpdateLedger } from "../SuggestionUpdateWorkflow.types";

describe("SuggestionUpdateWorkflow unavailable ledger", () => {
  it("does not touch Word when no usable ledger entry is available", async () => {
    const ledger: SuggestionUpdateLedger = {
      entry: vi.fn(async () => undefined),
      saveProposal: vi.fn(async () => undefined),
    };
    const port: ISuggestionUpdatePort = { updatePendingSuggestion: vi.fn(async () => undefined) };
    const suggestion = {
      id: "s1",
      context: "El perro corre.",
      anchor: "perro",
      suggestedText: "gato",
      justification: "Mas preciso",
      category: "Claridad",
      severity: "medium" as const,
      type: "track-change" as const,
    };

    const outcome = await new SuggestionUpdateWorkflow(port, ledger).updateSuggestion(
      suggestion,
      "nuevo",
      "author"
    );

    expect(outcome).toEqual({ status: "failed" });
    expect(port.updatePendingSuggestion).not.toHaveBeenCalled();
    expect(ledger.saveProposal).not.toHaveBeenCalled();
  });
});
