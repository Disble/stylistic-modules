// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { ApplySuggestionIdentityBuilder } from "../../apply-suggestion/ApplySuggestionIdentityBuilder";
import { UpdateSuggestionCommand } from "../UpdateSuggestionCommand";
import {
  createFakeWord,
  pendingWrapperPackage,
  resolvedPackage,
  resolvedText,
  suggestion,
} from "./UpdateSuggestionCommandTestHelper";

/** Builds persisted suggestion identity titles for the fake host. */
const identity = new ApplySuggestionIdentityBuilder();

/** Title the application stores for one suggestion state. */
function titleFor(target: ReturnType<typeof suggestion>): string {
  return identity.serializeReplaceIdentity(identity.buildReplaceIdentity(target));
}

describe("UpdateSuggestionCommand proposal kinds", () => {
  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("changes a replacement to a deletion and restores it on accept and reject", async () => {
    const original = suggestion();
    const fake = createFakeWord({
      suggestion: original,
      packageXml: pendingWrapperPackage({
        suggestion: original,
        title: titleFor(original),
        innerTag: `stylistic:track-change:${original.id}`,
      }),
      title: titleFor(original),
    });
    const command = new UpdateSuggestionCommand();

    await command.update(original, "");
    expect(resolvedText(fake.package(), original, "accept")).toBe("");
    expect(resolvedText(fake.package(), original, "reject")).toBe("perro");

    await command.update({ ...original, suggestedText: "" }, "gato");
    expect(resolvedText(fake.package(), original, "accept")).toBe("gato");
    expect(resolvedText(fake.package(), original, "reject")).toBe("perro");
  });

  it("applies a formatting proposal to a run whose bold is explicitly off and restores it", async () => {
    const original = suggestion();
    const fake = createFakeWord({
      suggestion: original,
      packageXml: pendingWrapperPackage({
        suggestion: original,
        title: titleFor(original),
        innerTag: `stylistic:track-change:${original.id}`,
        originalRPr: '<w:rPr><w:b w:val="0"/></w:rPr>',
      }),
      title: titleFor(original),
    });
    const command = new UpdateSuggestionCommand();

    await command.update(original, "**perro**");
    expect(resolvedText(fake.package(), original, "accept")).toBe("perro");
    const accepted = resolvedPackage(fake.package(), original, "accept");
    const rejected = resolvedPackage(fake.package(), original, "reject");
    expect(accepted).toContain("<w:b/>");
    expect(accepted).not.toContain('<w:b w:val="0"/>');
    expect(rejected).toContain('<w:b w:val="0"/>');
  });
});
