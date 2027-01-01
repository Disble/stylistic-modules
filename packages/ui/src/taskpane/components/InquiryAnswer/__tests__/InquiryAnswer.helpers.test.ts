import { describe, expect, it } from "vitest";
import type { AnswerTextPart } from "../InquiryAnswer.types";
import { splitClaimBeforeCitation } from "../InquiryAnswer.helpers";

/** Builds one plain text part with a stable key. */
function text(value: string, key = "t"): AnswerTextPart {
  return { type: "text", text: value, strong: false, emphasized: false, key };
}

describe("splitClaimBeforeCitation", () => {
  it("keeps the last word for the citation, trimming trailing spaces and dropping blank parts", () => {
    expect(splitClaimBeforeCitation([])).toEqual({ leading: [], lastWord: [] });
    expect(splitClaimBeforeCitation([text("   ")])).toEqual({ leading: [], lastWord: [] });

    const noSpace = splitClaimBeforeCitation([text("Razón")]);
    expect(noSpace.leading).toEqual([]);
    expect(noSpace.lastWord.map((part) => part.text)).toEqual(["Razón"]);

    const withLeading = splitClaimBeforeCitation([text("y otra ", "a"), text("vez ", "b")]);
    expect(withLeading.leading.map((part) => part.text)).toEqual(["y otra "]);
    expect(withLeading.lastWord.map((part) => part.text)).toEqual(["vez"]);
  });
});
