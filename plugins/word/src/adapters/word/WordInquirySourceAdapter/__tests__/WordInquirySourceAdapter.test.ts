import { afterEach, describe, expect, it, vi } from "vitest";
import { WordInquirySourceAdapter } from "../WordInquirySourceAdapter";

/** Synthetic card whose suggestion is pending in Word. */
const card = {
  id: "s-1",
  type: "track-change" as const,
  category: "Estilo",
  context: "El perro viejo y feo con ancla.",
  anchor: "ancla",
  justification: "Más claro",
};

/** Synthetic card whose suggestion is only a Word comment. */
const commentCard = { ...card, type: "comment-only" as const };

/** One paragraph of the fake Word document. */
interface FakeParagraphSpec {
  key: string;
  original: string;
  current?: string;
  text?: string;
  pending?: boolean;
}

/** Failure injected into the control or range calls of the fake Word host. */
type FakeFailure = "none" | "no-control" | "control-get-range" | "range-start";

/** Placement and identity of one fake content control. */
interface FakeControlSpec {
  paragraph?: number;
  paragraphKeys?: string[];
  start?: number;
  end?: number;
  coordinateShift?: number;
}

/** Options of the fake Word document. */
interface FakeDocumentOptions {
  paragraphs: FakeParagraphSpec[];
  targetParagraph?: number;
  targetStart?: number;
  targetEnd?: number;
  coordinateShift?: number;
  failure?: FakeFailure;
  paragraphReadFailure?: boolean;
  controls?: Record<string, FakeControlSpec[]>;
}

/** Builds a fake range over original text offsets of one paragraph. */
function span(
  paragraph: { key: string; original: string; current: string },
  from: number,
  to: number,
  failure: FakeFailure
) {
  const range = {
    from,
    to,
    load: vi.fn(),
    getRange: vi.fn((location: "Start" | "End") => {
      if (failure === "range-start") throw new Error("unsupported range call");
      return location === "Start"
        ? span(paragraph, from, from, failure)
        : span(paragraph, to, to, failure);
    }),
    expandTo: vi.fn((other: { from: number; to: number }) =>
      span(paragraph, Math.min(from, other.from), Math.max(to, other.to), failure)
    ),
    getReviewedText: vi.fn((version: "Original" | "Current") => ({
      value:
        version === "Original"
          ? paragraph.original.slice(from, to)
          : paragraph.current.slice(from, to),
    })),
    paragraphs: {
      load: vi.fn(),
      items: [{ uniqueLocalId: paragraph.key }],
    },
  };
  return range;
}

/** Builds a fake Word document with paragraphs and content controls. */
function fakeDocument(options: FakeDocumentOptions) {
  const failure = options.failure ?? "none";
  const targetIndex = options.targetParagraph ?? 0;
  const paragraphState = options.paragraphs.map((spec) => ({
    ...spec,
    current: spec.current ?? spec.original,
    text: spec.text ?? spec.original,
  }));
  const changes = {
    load: vi.fn(),
    items: paragraphState
      .filter((spec) => spec.pending)
      .map((spec) => ({
        getRange: () => ({
          paragraphs: { load: vi.fn(), items: [{ uniqueLocalId: spec.key }] },
        }),
      })),
  };
  const changesExpanded = { getTrackedChanges: vi.fn(() => changes) };
  const items = paragraphState.map((spec, index) => {
    const base = 1000 * (index + 1);
    const whole = {
      load: vi.fn(),
      start: base,
      end: base + spec.original.length,
      expandTo: vi.fn(() => changesExpanded),
    };
    const paragraph = {
      key: spec.key,
      uniqueLocalId: spec.key,
      original: spec.original,
      current: spec.current,
      text: spec.text,
      styleBuiltIn: "Normal",
      firstLineIndent: 0,
      leftIndent: 0,
      load: vi.fn(),
      getReviewedText: vi.fn((version: "Original" | "Current") => ({
        value: `${version === "Original" ? spec.original : spec.current}\r`,
      })),
    };
    return {
      ...paragraph,
      getRange: vi.fn((location: "Whole" | "Start" | "End") => {
        if (location === "Whole") return whole;
        if (location === "Start") return span(paragraph, 0, 0, failure);
        return span(paragraph, spec.original.length, spec.original.length, failure);
      }),
    };
  });
  const collection = {
    load: vi.fn(() => {
      if (options.paragraphReadFailure) throw new Error("paragraph read failed");
    }),
    items,
    getFirst: vi.fn(() => items[0]),
    getLast: vi.fn(() => items[items.length - 1]),
  };
  const controlsByTag: Record<string, FakeControlSpec[]> = options.controls ?? {
    "stylistic-operational-wrapper:s-1": [
      {
        start: options.targetStart,
        end: options.targetEnd,
        coordinateShift: options.coordinateShift,
      },
    ],
  };
  const buildControl = (spec: FakeControlSpec) => {
    const baseParagraphIndex = spec.paragraph ?? targetIndex;
    const target = paragraphState[baseParagraphIndex];
    const start = spec.start ?? 0;
    const end = spec.end ?? start;
    const rangeParagraph =
      target !== undefined
        ? { key: target.key, original: target.original, current: target.current }
        : { key: "", original: "", current: "" };
    const controlRange = {
      ...span(rangeParagraph, start, end, failure),
      start: 1000 * (baseParagraphIndex + 1) + start + (spec.coordinateShift ?? 0),
      end: 1000 * (baseParagraphIndex + 1) + end + (spec.coordinateShift ?? 0),
      getRange: vi.fn((location: "Start" | "End") => {
        if (failure === "range-start") throw new Error("unsupported range call");
        const offset = location === "Start" ? start : end;
        return span(rangeParagraph, offset, offset, failure);
      }),
    };
    if (spec.paragraphKeys) {
      controlRange.paragraphs.items = spec.paragraphKeys.map((uniqueLocalId) => ({
        uniqueLocalId,
      }));
    }
    return {
      getRange: vi.fn(() => {
        if (failure === "control-get-range") {
          throw new Error("control range failed");
        }
        return controlRange;
      }),
    };
  };
  const builtControls: Record<string, ReturnType<typeof buildControl>[]> = {};
  for (const [tag, specs] of Object.entries(controlsByTag)) {
    builtControls[tag] = specs.map(buildControl);
  }
  const context = {
    document: {
      body: { paragraphs: collection },
      contentControls: {
        getByTag: vi.fn((tag: string) => ({
          load: vi.fn(),
          items: failure === "no-control" ? [] : (builtControls[tag] ?? []),
        })),
      },
    },
    sync: vi.fn().mockResolvedValue(undefined),
  };
  vi.stubGlobal("Word", {
    run: vi.fn(async (callback: (context: unknown) => Promise<unknown>) => callback(context)),
  });
  return { context, body: context.document.body };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("WordInquirySourceAdapter", () => {
  it("reads the author's original paragraph text with a pending tracked change and locates the card by its content control", async () => {
    const original = "El perro viejo y feo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [
        { key: "p1", original: "Párrafo anterior." },
        {
          key: "p2",
          original,
          current: "El perro feo con ancla.",
          text: `${original}El perro feo con ancla.`,
          pending: true,
        },
        { key: "p3", original: "Párrafo siguiente." },
      ],
      targetParagraph: 1,
      targetStart: from,
      targetEnd: from + "ancla".length,
    });

    const document = await new WordInquirySourceAdapter().read(card);

    expect(document).toEqual({
      paragraphs: ["Párrafo anterior.", original, "Párrafo siguiente."],
      place: { paragraph: 1, from, to: from + "ancla".length },
    });
  });

  it("uses the original text offsets when an earlier pending change shifts the tracked coordinates", async () => {
    const original = "El perro viejo y feo con ancla final.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [
        { key: "p1", original: "Antes." },
        {
          key: "p2",
          original,
          current: "El perro feo con marca final.",
          text: `${original}El perro feo con marca final.`,
          pending: true,
        },
      ],
      targetParagraph: 1,
      targetStart: from,
      targetEnd: from + "ancla".length,
      coordinateShift: 7,
    });

    const document = await new WordInquirySourceAdapter().read(card);

    expect(document).toEqual({
      paragraphs: ["Antes.", original],
      place: { paragraph: 1, from, to: from + "ancla".length },
    });
  });

  it("locates a comment-only card by its comment tag without a wrapper fallback", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    const fake = fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {
        "stylistic:comment-only:s-1": [{ start: from, end: from + "ancla".length }],
      },
    });

    const document = await new WordInquirySourceAdapter().read(commentCard);

    expect(document).toEqual({
      paragraphs: [original],
      place: { paragraph: 0, from, to: from + "ancla".length },
    });
    expect(fake.context.document.contentControls.getByTag).toHaveBeenCalledTimes(1);
    expect(fake.context.document.contentControls.getByTag).toHaveBeenCalledWith(
      "stylistic:comment-only:s-1"
    );
  });

  it("returns the paragraphs without a place when a comment-only card has no matching control", async () => {
    const original = "El perro viejo con ancla.";
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {},
    });

    await expect(new WordInquirySourceAdapter().read(commentCard)).resolves.toEqual({
      paragraphs: [original],
    });
  });

  it("locates a track-change card through its fallback track-change control when the wrapper is absent", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    const fake = fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {
        "stylistic:track-change:s-1": [{ start: from, end: from + "ancla".length }],
      },
    });

    const document = await new WordInquirySourceAdapter().read(card);

    expect(document).toEqual({
      paragraphs: [original],
      place: { paragraph: 0, from, to: from + "ancla".length },
    });
    expect(fake.context.document.contentControls.getByTag).toHaveBeenCalledWith(
      "stylistic-operational-wrapper:s-1"
    );
    expect(fake.context.document.contentControls.getByTag).toHaveBeenCalledWith(
      "stylistic:track-change:s-1"
    );
  });

  it("returns the paragraphs without a place when the primary content control is duplicated", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {
        "stylistic-operational-wrapper:s-1": [
          { start: from, end: from + "ancla".length },
          { start: from, end: from + "ancla".length },
        ],
      },
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: [original],
    });
  });

  it("returns the paragraphs without a place when the fallback content control is duplicated", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {
        "stylistic:track-change:s-1": [
          { start: from, end: from + "ancla".length },
          { start: from, end: from + "ancla".length },
        ],
      },
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: [original],
    });
  });

  it.each<FakeFailure>(["control-get-range", "range-start"])(
    "still returns the paragraphs when locating the control fails with %s",
    async (failure) => {
      const original = "El perro viejo con ancla.";
      fakeDocument({
        paragraphs: [
          { key: "p1", original: "Antes." },
          { key: "p2", original, pending: true },
        ],
        targetParagraph: 1,
        targetStart: original.indexOf("ancla"),
        targetEnd: original.indexOf("ancla") + "ancla".length,
        failure,
      });

      const document = await new WordInquirySourceAdapter().read(card);

      expect(document).toEqual({ paragraphs: ["Antes.", original] });
    }
  );

  it("returns the paragraphs without a place when the control spans more than one paragraph", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [
        { key: "p1", original },
        { key: "p2", original: "Siguiente." },
      ],
      controls: {
        "stylistic-operational-wrapper:s-1": [
          { paragraphKeys: ["p1", "p2"], start: from, end: from + "ancla".length },
        ],
      },
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: [original, "Siguiente."],
    });
  });

  it("returns the paragraphs without a place when the control is in a paragraph not among those read", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      controls: {
        "stylistic-operational-wrapper:s-1": [
          { paragraphKeys: ["outside"], start: from, end: from + "ancla".length },
        ],
      },
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: [original],
    });
  });

  it("returns the paragraphs without a place when the original range lengths are inconsistent", async () => {
    const original = "El perro viejo con ancla.";
    const from = original.indexOf("ancla");
    fakeDocument({
      paragraphs: [{ key: "p1", original, text: "Corto." }],
      targetStart: from,
      targetEnd: from + "ancla".length,
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: ["Corto."],
    });
  });

  it("returns the paragraphs without a place when there is no matching control", async () => {
    const original = "El perro viejo con ancla.";
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      targetStart: original.indexOf("ancla"),
      targetEnd: original.indexOf("ancla") + "ancla".length,
      failure: "no-control",
    });

    await expect(new WordInquirySourceAdapter().read(card)).resolves.toEqual({
      paragraphs: [original],
    });
  });

  it("fails only when the paragraph read itself fails, so the caller can fall back to the excerpt", async () => {
    const original = "El perro viejo con ancla.";
    fakeDocument({
      paragraphs: [{ key: "p1", original }],
      targetStart: original.indexOf("ancla"),
      targetEnd: original.indexOf("ancla") + "ancla".length,
      paragraphReadFailure: true,
    });

    await expect(new WordInquirySourceAdapter().read(card)).rejects.toThrow();
  });
});
