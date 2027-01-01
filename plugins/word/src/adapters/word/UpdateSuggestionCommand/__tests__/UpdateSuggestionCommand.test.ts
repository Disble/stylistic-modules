// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { W, parseXml } from "@stylistic/core";
import { ApplySuggestionIdentityBuilder } from "../../apply-suggestion/ApplySuggestionIdentityBuilder";
import { UpdateSuggestionCommand } from "../UpdateSuggestionCommand";
import {
  createFakeWord,
  pendingWrapperPackage,
  realWordSyntheticPackage,
  REAL_WORD_SYNTHETIC_SUGGESTION,
  resolvedText,
  suggestion,
} from "./UpdateSuggestionCommandTestHelper";

/** Builds persisted suggestion identity titles for the fake host. */
const identity = new ApplySuggestionIdentityBuilder();

/** Title the application stores for one suggestion state. */
function titleFor(target: ReturnType<typeof suggestion>): string {
  return identity.serializeReplaceIdentity(identity.buildReplaceIdentity(target));
}

/** The visible text of every comment in a package, paragraph by paragraph. */
function commentTexts(packageXml: string): Array<string | null> {
  return Array.from(parseXml(packageXml).getElementsByTagNameNS(W, "comment")).flatMap((comment) =>
    Array.from(comment.getElementsByTagNameNS(W, "t")).map((text) => text.textContent)
  );
}

describe("UpdateSuggestionCommand", () => {
  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("changes and restores the proposal in one host write each, keeping comments and tracking mode", async () => {
    const original = REAL_WORD_SYNTHETIC_SUGGESTION;
    const other = { id: "999", authorName: "Otra Persona", content: "Comentario ajeno" };
    const packageXml = realWordSyntheticPackage();
    const fake = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
      comments: [other],
    });
    const markersOf = (xml: string) =>
      Array.from(xml.matchAll(/<w:customXmlInsRange(Start|End) w:id="([0-9]+)"/g)).map(
        (match) => `${match[1] === "Start" ? "S" : "E"}${match[2]}`
      );

    await new UpdateSuggestionCommand().update(original, "nuevo");
    expect(fake.operations).toEqual(["mode:off", "title", "insert:off", "mode:trackAll"]);
    expect(fake.insertedPackages).toHaveLength(1);
    expect(fake.insertedPackages[0]).toContain("[Lab]");
    expect(fake.insertedPackages[0]).toContain("/word/comments.xml");
    expect(commentTexts(fake.insertedPackages[0]!)).toEqual(commentTexts(packageXml));
    expect(fake.insertedPackages[0]).not.toContain("Comentario ajeno");
    expect(markersOf(fake.insertedPackages[0]!)).toEqual(["E0", "S2", "E2", "S4", "E4", "S6"]);
    expect(fake.insertedPackages[0]!.indexOf('<w:customXmlInsRangeStart w:id="6"')).toBeGreaterThan(
      fake.insertedPackages[0]!.indexOf(">nuevo<")
    );
    expect(fake.package().split('<w:customXmlInsRangeEnd w:id="6"/>').length - 1).toBe(1);
    expect(resolvedText(fake.package(), original, "accept")).toBe("nuevo");
    expect(resolvedText(fake.package(), original, "reject")).toBe("old phrase");

    const changed = { ...original, suggestedText: "nuevo" };
    await new UpdateSuggestionCommand().update(changed, "first proposal");
    expect(fake.insertedPackages).toHaveLength(2);
    expect(markersOf(fake.insertedPackages[1]!)).toEqual(["E0", "S2", "E2", "S4", "E4", "S6"]);
    expect(fake.mode()).toBe("trackAll");
    expect(resolvedText(fake.package(), changed, "accept")).toBe("first proposal");
    expect(resolvedText(fake.package(), changed, "reject")).toBe("old phrase");
    expect(fake.package().split('<w:customXmlInsRangeEnd w:id="6"/>').length - 1).toBe(1);
    expect(fake.context.document.body.getComments().items).toHaveLength(1);
  });

  it("leaves the document and tracking mode as they were when the mark is missing or the host write fails", async () => {
    const original = suggestion();
    const packageXml = pendingWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const fake = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
      failWrite: true,
    });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      "host write failed"
    );
    expect(fake.insertedPackages).toHaveLength(1);
    expect(fake.mode()).toBe("trackAll");
    expect(resolvedText(fake.package(), original, "accept")).toBe("gato");
    expect(resolvedText(fake.package(), original, "reject")).toBe("perro");

    const missing = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
      missingWrapper: true,
    });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      "No se encontró la marca pendiente de la sugerencia."
    );
    expect(missing.operations).toEqual([]);
    expect(missing.mode()).toBe("trackAll");

    const off = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
      mode: "off",
      failWrite: true,
    });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      "host write failed"
    );
    expect(off.mode()).toBe("off");
    expect(resolvedText(off.package(), original, "accept")).toBe("gato");
    expect(resolvedText(off.package(), original, "reject")).toBe("perro");
  });

  it("keeps tracking off when it was already off", async () => {
    const original = suggestion();
    const packageXml = pendingWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const fake = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
      mode: "off",
    });

    await new UpdateSuggestionCommand().update(original, "nuevo");
    expect(fake.operations).toEqual(["title", "insert:off"]);
    expect(fake.mode()).toBe("off");
  });
});
