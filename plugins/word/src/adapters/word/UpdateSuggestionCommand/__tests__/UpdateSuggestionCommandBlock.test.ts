// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { W, parseXml } from "@stylistic/core";
import { ApplySuggestionIdentityBuilder } from "../../apply-suggestion/ApplySuggestionIdentityBuilder";
import { UpdateSuggestionCommand } from "../UpdateSuggestionCommand";
import {
  createFakeWord,
  pendingBlockWrapperPackage,
  pendingWrapperPackage,
  resolvedText,
  suggestion,
} from "./UpdateSuggestionCommandTestHelper";

/** Builds persisted suggestion identity titles for the fake host. */
const identity = new ApplySuggestionIdentityBuilder();

/** Title the application stores for one suggestion state. */
function titleFor(target: ReturnType<typeof suggestion>): string {
  return identity.serializeReplaceIdentity(identity.buildReplaceIdentity(target));
}

/** The custom XML range markers of a package in document order. */
function markerIds(packageXml: string): string[] {
  return Array.from(packageXml.matchAll(/<w:customXmlInsRange(Start|End) w:id="([0-9]+)"/g)).map(
    (match) => `${match[1] === "Start" ? "S" : "E"}${match[2]}`
  );
}

/** Counts the paragraphs of a package without counting their properties. */
function paragraphCount(packageXml: string): number {
  return Array.from(parseXml(packageXml).getElementsByTagNameNS(W, "p")).length;
}

describe("UpdateSuggestionCommand block proposals", () => {
  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("updates a proposal wrapping a complete paragraph without nesting it and keeps its properties, markers and tracking", async () => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const fake = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
    });
    const command = new UpdateSuggestionCommand();

    await command.update(original, "nuevo");

    expect(fake.operations).toEqual(["mode:off", "title", "insert:off", "mode:trackAll"]);
    expect(fake.insertedPackages).toHaveLength(1);
    const inserted = fake.insertedPackages[0]!;
    expect(paragraphCount(inserted)).toBe(1);
    expect(inserted).toContain('w14:paraId="47F97D83"');
    expect(inserted).toContain('w:rsidR="00917A72"');
    expect(inserted).toContain('<w:pPr><w:ind w:left="720"/></w:pPr>');
    expect(inserted).toContain("<w:rPr><w:b/></w:rPr>");
    expect(markerIds(inserted)).toEqual(["E10", "S11", "E12", "S14", "E15", "S16"]);
    expect(inserted.indexOf('<w:customXmlInsRangeEnd w:id="10"')).toBeLessThan(
      inserted.indexOf("<w:p ")
    );
    expect(inserted.indexOf('<w:customXmlInsRangeStart w:id="16"')).toBeGreaterThan(
      inserted.indexOf("</w:p>")
    );
    expect(markerIds(fake.package())).toEqual(["E10", "S11", "E12", "S14", "E15", "S16"]);
    expect(resolvedText(fake.package(), original, "accept")).toBe("nuevo");
    expect(resolvedText(fake.package(), original, "reject")).toBe("perro");

    const changed = { ...original, suggestedText: "nuevo" };
    await command.update(changed, "final");

    expect(fake.insertedPackages).toHaveLength(2);
    const second = fake.insertedPackages[1]!;
    expect(paragraphCount(second)).toBe(1);
    expect(second).not.toContain("<w:p><w:p");
    expect(markerIds(second)).toEqual(["E10", "S11", "E12", "S14", "E15", "S16"]);
    expect(markerIds(fake.package())).toEqual(["E10", "S11", "E12", "S14", "E15", "S16"]);
    expect(resolvedText(fake.package(), changed, "accept")).toBe("final");
    expect(resolvedText(fake.package(), changed, "reject")).toBe("perro");
  });

  it("preserves inherited namespace declarations used by a block paragraph and its properties", async () => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
      inheritedNamespace: true,
    });
    const fake = createFakeWord({
      suggestion: original,
      packageXml,
      title: titleFor(original),
    });
    const command = new UpdateSuggestionCommand();

    await command.update(original, "nuevo");

    const inserted = fake.insertedPackages[0]!;
    expect(() => parseXml(inserted)).not.toThrow();
    expect(inserted).toContain('xmlns:w17="urn:test:w17"');
    expect(inserted).toContain(
      'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
    );
    expect(inserted).toContain('mc:Ignorable="w14 w15 w17"');
    expect(inserted).toContain("<w17:mark/>");
    expect(inserted).toContain('w17:flag="kept"');
  });

  it("rejects separate unrelated revisions outside the tagged replacement without touching the host", async () => {
    const original = suggestion();
    const base = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const command = new UpdateSuggestionCommand();
    const extraInsert =
      '<w:ins w:id="21" w:author="Otra Persona" w:date="2026-12-31T02:31:00Z"><w:r><w:t>Aparte</w:t></w:r></w:ins>';
    const withInsert = createFakeWord({
      suggestion: original,
      packageXml: base.replace("</w:p>", extraInsert + "</w:p>"),
      title: titleFor(original),
    });

    await expect(command.update(original, "nuevo")).rejects.toThrow(
      "Unsupported tracked revision outside the tagged replacement: w:ins"
    );
    expect(withInsert.operations).toEqual([]);
    expect(withInsert.mode()).toBe("trackAll");
    expect(withInsert.package()).toContain("Aparte");

    const extraDelete =
      '<w:del w:id="22" w:author="Otra Persona" w:date="2026-12-31T02:31:00Z"><w:r><w:delText>Aparte</w:delText></w:r></w:del>';
    const withDelete = createFakeWord({
      suggestion: original,
      packageXml: base.replace("</w:p>", extraDelete + "</w:p>"),
      title: titleFor(original),
    });

    await expect(command.update(original, "nuevo")).rejects.toThrow(
      "Unsupported original text in the operational wrapper"
    );
    expect(withDelete.operations).toEqual([]);
    expect(withDelete.mode()).toBe("trackAll");
    expect(withDelete.package()).toContain("Aparte");
  });

  it("refuses to mark untracked text beside the mark as deleted and leaves the host untouched", async () => {
    const original = suggestion();
    const innerTag = `stylistic:track-change:${original.id}`;
    const typed = "<w:r><w:t>Escrito sin seguimiento</w:t></w:r>";
    const block = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag,
    }).replace("</w:p>", typed + "</w:p>");
    const inline = pendingWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag,
      wrapperContentSuffix: typed,
    });

    for (const packageXml of [block, inline]) {
      const fake = createFakeWord({
        suggestion: original,
        packageXml,
        title: titleFor(original),
      });
      await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
        "Unsupported original text in the operational wrapper"
      );
      expect(fake.operations).toEqual([]);
      expect(fake.package()).toContain("Escrito sin seguimiento");
    }
  });

  it("refuses to drop a tracked format change that sits inside the original side", async () => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    }).replace(
      "<w:rPr><w:b/></w:rPr><w:delText>",
      '<w:rPr><w:b/><w:rPrChange w:id="25" w:author="Otra Persona" w:date="2026-12-31T02:31:00Z"><w:rPr/></w:rPrChange></w:rPr><w:delText>'
    );
    expect(packageXml).toContain("rPrChange");
    const fake = createFakeWord({ suggestion: original, packageXml, title: titleFor(original) });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      "Unsupported tracked revision inside deleted text: w:rPrChange"
    );
    expect(fake.operations).toEqual([]);
    expect(fake.package()).toContain("rPrChange");
  });

  it("refuses untracked text typed inside the proposal instead of adding it to the original", async () => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    }).replace("</w:ins>", "</w:ins><w:r><w:t>Escrito dentro</w:t></w:r>");
    const fake = createFakeWord({ suggestion: original, packageXml, title: titleFor(original) });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      "Unsupported original text in the operational wrapper"
    );
    expect(fake.operations).toEqual([]);
    expect(fake.package()).toContain("Escrito dentro");
  });

  it("keeps the mark's own author when someone else inserted the paragraph", async () => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    }).replace(
      '<w:ind w:left="720"/>',
      '<w:ind w:left="720"/><w:rPr><w:ins w:id="26" w:author="Otra Persona" w:date="2026-12-31T02:31:00Z"/></w:rPr>'
    );
    const fake = createFakeWord({ suggestion: original, packageXml, title: titleFor(original) });

    await new UpdateSuggestionCommand().update(original, "nuevo");

    const inserted = fake.insertedPackages[0]!;
    expect(inserted.match(/Otra Persona/g)).toHaveLength(1);
    expect(inserted).toMatch(/<w:ins [^>]*w:author="Alejandro Arias"[^>]*><w:r>/);
  });

  it.each([
    ["w:numPr", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr>'],
    ["w:sectPr", '<w:sectPr><w:type w:val="nextPage"/></w:sectPr>'],
  ])("refuses a complete paragraph whose %s depends on other document parts", async (name, xml) => {
    const original = suggestion();
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    }).replace('<w:ind w:left="720"/>', `<w:ind w:left="720"/>${xml}`);
    const fake = createFakeWord({ suggestion: original, packageXml, title: titleFor(original) });

    await expect(new UpdateSuggestionCommand().update(original, "nuevo")).rejects.toThrow(
      `Unsupported paragraph property in the operational wrapper: ${name}`
    );
    expect(fake.operations).toEqual([]);
    expect(fake.package()).toContain(xml);
  });

  it("accepts an original side with a non-breaking hyphen", async () => {
    const original = suggestion({ anchor: "franco-suizo" });
    const packageXml = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    }).replace(
      "franco-suizo</w:delText>",
      "franco</w:delText><w:noBreakHyphen/><w:delText>suizo</w:delText>"
    );
    expect(packageXml).toContain("noBreakHyphen");
    const fake = createFakeWord({ suggestion: original, packageXml, title: titleFor(original) });

    await new UpdateSuggestionCommand().update(original, "nuevo");

    expect(fake.insertedPackages[0]).toContain("<w:noBreakHyphen/>");
  });

  it("accepts an original side that Word split into several deletions or stored with other spacing", async () => {
    const original = suggestion({ anchor: "perro grande" });
    const base = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const split = base.replace(
      "perro grande</w:delText></w:r></w:del>",
      'perro</w:delText></w:r></w:del><w:del w:id="24" w:author="Alejandro Arias" w:date="2026-12-30T10:00:00Z"><w:r><w:delText xml:space="preserve"> grande </w:delText></w:r></w:del>'
    );
    expect(split).not.toBe(base);
    const fake = createFakeWord({
      suggestion: original,
      packageXml: split,
      title: titleFor(original),
    });

    await new UpdateSuggestionCommand().update(original, "nuevo");

    expect(resolvedText(fake.package(), original, "accept")).toBe("nuevo");
    expect(resolvedText(fake.package(), original, "reject")).toBe("perro grande ");
  });

  it("rejects unsupported block wrapper structures without touching the host", async () => {
    const original = suggestion();
    const base = pendingBlockWrapperPackage({
      suggestion: original,
      title: titleFor(original),
      innerTag: `stylistic:track-change:${original.id}`,
    });
    const multiple = createFakeWord({
      suggestion: original,
      packageXml: base.replace(
        "</w:p>",
        '</w:p><w:p><w:ins w:id="23" w:author="Otra Persona" w:date="2026-12-31T02:31:00Z"><w:r><w:t>Otro párrafo</w:t></w:r></w:ins></w:p>'
      ),
      title: titleFor(original),
    });
    const command = new UpdateSuggestionCommand();

    await expect(command.update(original, "nuevo")).rejects.toThrow(
      "Expected exactly one w:p in the operational wrapper content, found 2"
    );
    expect(multiple.operations).toEqual([]);
    expect(multiple.mode()).toBe("trackAll");
    expect(multiple.package()).toContain("Otro párrafo");

    const unsupported = createFakeWord({
      suggestion: original,
      packageXml: base.replace(
        '<w:customXmlInsRangeEnd w:id="10"/>',
        "<w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>"
      ),
      title: titleFor(original),
    });

    await expect(command.update(original, "nuevo")).rejects.toThrow(
      "Unsupported element in the operational wrapper content: w:tbl"
    );
    expect(unsupported.operations).toEqual([]);
    expect(unsupported.mode()).toBe("trackAll");
  });
});
