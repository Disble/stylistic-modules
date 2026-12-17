/*
 * Table cases produced by running the original functions of both add-ins (the legacy and the main Word add-in)
 * on the same inputs, before their own copies were replaced by this package. The two originals agreed on every input.
 * Do not edit the expected values by hand.
 */
import type { SourceParagraph } from '../analysisText/analysisText.types'

/** A text of `n` letters. */
function letters(n: number): string {
  return new Array(n + 1).join('a')
}

/** The split rule on one text. */
interface ChunkCase {
  name: string
  text: string
  maxChunkSize: number
  texts: string[]
  startOffsets: number[]
}

/** The analysis text of some paragraphs. */
interface AnalysisCase {
  name: string
  paragraphs: SourceParagraph[]
  text: string
  spans: { start: number; end: number }[]
}

/** What addressing decided for some suggestions on some paragraphs. */
interface AddressCase {
  name: string
  paragraphs: SourceParagraph[]
  suggestions: { id: string; context: string; anchor: string; suggestedText?: string; type: string }[]
  placed: { id: string; paragraph: number; offset: number; length: number; targetText: string }[]
  failures: { id: string; reason: string; message: string; stage?: string }[]
}

export const CHUNK_CASES: ChunkCase[] = [
  {
    name: "empty text",
    text: "",
    maxChunkSize: 10,
    texts: [],
    startOffsets: []
  },
  {
    name: "whitespace only",
    text: "  \n\n  ",
    maxChunkSize: 10,
    texts: [],
    startOffsets: []
  },
  {
    name: "one paragraph over the limit",
    text: "aaaaaaaaaaaaaaaaaaaaaaaaa",
    maxChunkSize: 10,
    texts: ["aaaaaaaaaaaaaaaaaaaaaaaaa"],
    startOffsets: [0]
  },
  {
    name: "short paragraph then one over the limit",
    text: "x\n\naaaaaaaaaaaaaaaaaaaa",
    maxChunkSize: 10,
    texts: ["x", "aaaaaaaaaaaaaaaaaaaa"],
    startOffsets: [0,3]
  },
  {
    name: "paragraph ending exactly on the limit",
    text: "aaaaaaaaaa",
    maxChunkSize: 10,
    texts: ["aaaaaaaaaa"],
    startOffsets: [0]
  },
  {
    name: "two paragraphs that fill the limit exactly",
    text: "aaaa\n\naaaa",
    maxChunkSize: 10,
    texts: ["aaaa\n\naaaa"],
    startOffsets: [0]
  },
  {
    name: "second paragraph one past the limit",
    text: "aaaa\n\naaaaa",
    maxChunkSize: 10,
    texts: ["aaaa", "aaaaa"],
    startOffsets: [0,6]
  },
  {
    name: "CRLF separators",
    text: "aaaa\r\n\r\nbbbb\r\n\r\ncccc",
    maxChunkSize: 10,
    texts: ["aaaa\n\nbbbb", "cccc"],
    startOffsets: [0,10]
  },
  {
    name: "mixed separators with spaces between the breaks",
    text: "aa\n \nbb\r\n  \r\ncc",
    maxChunkSize: 1000,
    texts: ["aa\n\nbb\n\ncc"],
    startOffsets: [0]
  },
  {
    name: "three blank lines",
    text: "aaaa\n\n\n\nbbbb",
    maxChunkSize: 8,
    texts: ["aaaa", "bbbb"],
    startOffsets: [0,8]
  },
  {
    name: "trailing blank paragraph",
    text: "aaaaaaaaa\n\n",
    maxChunkSize: 10,
    texts: ["aaaaaaaaa"],
    startOffsets: [0]
  },
  {
    name: "trailing blank paragraphs",
    text: "aaaa\n\n\n\n\n\n",
    maxChunkSize: 10,
    texts: ["aaaa\n\n"],
    startOffsets: [0]
  },
  {
    name: "leading blank paragraph",
    text: "\n\naaaa\n\nbbbb",
    maxChunkSize: 6,
    texts: ["\n\naaaa", "bbbb"],
    startOffsets: [0,4]
  },
  {
    name: "single chunk under the limit",
    text: "Hello world.\n\nSecond paragraph.",
    maxChunkSize: 1000,
    texts: ["Hello world.\n\nSecond paragraph."],
    startOffsets: [0]
  },
  {
    name: "three paragraphs one per chunk",
    text: "Paragraph one.\n\nParagraph two.\n\nParagraph three.",
    maxChunkSize: 29,
    texts: ["Paragraph one.", "Paragraph two.", "Paragraph three."],
    startOffsets: [0,16,32]
  },
  {
    name: "default size, two 60000 paragraphs",
    text: letters(60000) + "\n\n" + letters(60000),
    maxChunkSize: 100000,
    texts: [letters(60000), letters(60000)],
    startOffsets: [0,60002]
  },
  {
    name: "default size, paragraph ending exactly on 100000",
    text: letters(100000),
    maxChunkSize: 100000,
    texts: [letters(100000)],
    startOffsets: [0]
  },
  {
    name: "default size, 99998 then 0-length tail",
    text: letters(99998) + "\n\nb",
    maxChunkSize: 100000,
    texts: [letters(99998), "b"],
    startOffsets: [0,100000]
  },
]

export const ANALYSIS_CASES: AnalysisCase[] = [
  {
    name: "no paragraphs",
    paragraphs: [],
    text: "",
    spans: []
  },
  {
    name: "one plain paragraph",
    paragraphs: [{"text":"Hola","indented":false}],
    text: "Hola",
    spans: [{"start":0,"end":4}]
  },
  {
    name: "indented paragraph",
    paragraphs: [{"text":"Hola","indented":true}],
    text: "\tHola",
    spans: [{"start":1,"end":5}]
  },
  {
    name: "indented paragraph already tabbed",
    paragraphs: [{"text":"\tHola","indented":true}],
    text: "\tHola",
    spans: [{"start":0,"end":5}]
  },
  {
    name: "indented empty paragraph",
    paragraphs: [{"text":"","indented":true}],
    text: "",
    spans: [{"start":0,"end":0}]
  },
  {
    name: "non-indented tabbed paragraph keeps its tab",
    paragraphs: [{"text":"\tHola","indented":false}],
    text: "\tHola",
    spans: [{"start":0,"end":5}]
  },
  {
    name: "mixed",
    paragraphs: [{"text":"Plain","indented":false},{"text":"Indented","indented":true},{"text":"\tAlready tabbed","indented":true},{"text":"","indented":true},{"text":"Last","indented":false}],
    text: "Plain\n\n\tIndented\n\n\tAlready tabbed\n\n\n\nLast",
    spans: [{"start":0,"end":5},{"start":8,"end":16},{"start":18,"end":33},{"start":35,"end":35},{"start":37,"end":41}]
  },
  {
    name: "trailing empty paragraphs",
    paragraphs: [{"text":"a","indented":false},{"text":"","indented":false},{"text":"","indented":false}],
    text: "a\n\n\n\n",
    spans: [{"start":0,"end":1},{"start":3,"end":3},{"start":5,"end":5}]
  },
]

export const ADDRESS_CASES: AddressCase[] = [
  {
    name: "exact match",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "empty anchor",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"command-error","message":"Insert-only suggestions require anchor text"}]
  },
  {
    name: "replacement with a line break",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"a\nb","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"unsupported-paragraph-edit","message":"Los cambios entre párrafos aún no se pueden aplicar."}]
  },
  {
    name: "comment-only with a line break",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"a\nb","type":"comment-only"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "whitespace-stripped fallback",
    paragraphs: [{"text":"Hola mundo cruel","indented":false}],
    suggestions: [{"id":"s1","context":"Hola  mundo cruel","anchor":"mundo cruel","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":11,"targetText":"mundo cruel"}],
    failures: []
  },
  {
    name: "whitespace-stripped fallback on the anchor",
    paragraphs: [{"text":"Hola mundo cruel","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo cruel","anchor":"mundo  cruel","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":11,"targetText":"mundo cruel"}],
    failures: []
  },
  {
    name: "fallback with a tab inside the context",
    paragraphs: [{"text":"Hola\tmundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "exact hit wins over the stripped search",
    paragraphs: [{"text":"a b","indented":false},{"text":"ab","indented":false}],
    suggestions: [{"id":"s1","context":"a b","anchor":"a b","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":0,"length":3,"targetText":"a b"}],
    failures: []
  },
  {
    name: "context nowhere",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"No existe","anchor":"existe","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"not-found","message":"Anchor no encontrado en el contexto","stage":"context"}]
  },
  {
    name: "empty context",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"not-found","message":"Anchor no encontrado en el contexto","stage":"context"}]
  },
  {
    name: "context twice",
    paragraphs: [{"text":"mismo texto","indented":false},{"text":"mismo texto","indented":false}],
    suggestions: [{"id":"s1","context":"mismo texto","anchor":"texto","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"ambiguous","message":"El texto aparece varias veces en el párrafo."}]
  },
  {
    name: "anchor missing from context",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"luna","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"not-found","message":"Anchor no encontrado en el contexto","stage":"anchor"}]
  },
  {
    name: "anchor twice in context",
    paragraphs: [{"text":"la casa y la mesa","indented":false}],
    suggestions: [{"id":"s1","context":"la casa y la mesa","anchor":"la","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"ambiguous","message":"El texto aparece varias veces en el párrafo."}]
  },
  {
    name: "across two paragraphs",
    paragraphs: [{"text":"uno","indented":false},{"text":"dos","indented":false}],
    suggestions: [{"id":"s1","context":"uno\n\ndos","anchor":"uno\n\ndos","suggestedText":"x","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"unsupported-paragraph-edit","message":"Los cambios entre párrafos aún no se pueden aplicar."}]
  },
  {
    name: "on the indentation tab",
    paragraphs: [{"text":"Hola","indented":true}],
    suggestions: [{"id":"s1","context":"\tHola","anchor":"\t","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"unsupported-paragraph-edit","message":"Los cambios entre párrafos aún no se pueden aplicar."}]
  },
  {
    name: "after the indentation tab",
    paragraphs: [{"text":"Hola mundo","indented":true}],
    suggestions: [{"id":"s1","context":"\tHola mundo","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "conflict on the same span",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"","type":"track-change"},{"id":"s2","context":"Hola mundo","anchor":"mundo","suggestedText":"luna","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: [{"id":"s2","reason":"conflict","message":"En conflicto con otra sugerencia del mismo texto."}]
  },
  {
    name: "two suggestions that intersect",
    paragraphs: [{"text":"Hola mundo cruel","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo cruel","anchor":"Hola mundo","suggestedText":"","type":"track-change"},{"id":"s2","context":"Hola mundo cruel","anchor":"mundo cruel","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":0,"length":10,"targetText":"Hola mundo"}],
    failures: [{"id":"s2","reason":"conflict","message":"En conflicto con otra sugerencia del mismo texto."}]
  },
  {
    name: "two suggestions that touch but do not intersect",
    paragraphs: [{"text":"Hola mundo cruel","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo cruel","anchor":"Hola ","suggestedText":"","type":"track-change"},{"id":"s2","context":"Hola mundo cruel","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":0,"length":5,"targetText":"Hola "},{"id":"s2","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "suggestion contained in another",
    paragraphs: [{"text":"Hola mundo cruel","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo cruel","anchor":"mundo cruel","suggestedText":"","type":"track-change"},{"id":"s2","context":"Hola mundo cruel","anchor":"mundo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":11,"targetText":"mundo cruel"}],
    failures: [{"id":"s2","reason":"conflict","message":"En conflicto con otra sugerencia del mismo texto."}]
  },
  {
    name: "refused suggestion never blocks a later one",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","suggestedText":"a\nb","type":"track-change"},{"id":"s2","context":"Hola mundo","anchor":"mundo","suggestedText":"luna","type":"track-change"}],
    placed: [{"id":"s2","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: [{"id":"s1","reason":"unsupported-paragraph-edit","message":"Los cambios entre párrafos aún no se pueden aplicar."}]
  },
  {
    name: "second paragraph, indented, stripped fallback",
    paragraphs: [{"text":"Uno","indented":false},{"text":"Segundo parrafo","indented":true}],
    suggestions: [{"id":"s1","context":"Segundo  parrafo","anchor":"parrafo","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":1,"offset":8,"length":7,"targetText":"parrafo"}],
    failures: []
  },
  {
    name: "empty paragraphs around",
    paragraphs: [{"text":"","indented":false},{"text":"Hola mundo","indented":false},{"text":"","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"Hola","suggestedText":"","type":"track-change"}],
    placed: [{"id":"s1","paragraph":1,"offset":0,"length":4,"targetText":"Hola"}],
    failures: []
  },
  {
    name: "track change without replacement",
    paragraphs: [{"text":"Hola mundo","indented":false}],
    suggestions: [{"id":"s1","context":"Hola mundo","anchor":"mundo","type":"track-change"}],
    placed: [{"id":"s1","paragraph":0,"offset":5,"length":5,"targetText":"mundo"}],
    failures: []
  },
  {
    name: "no suggestions",
    paragraphs: [{"text":"Hola","indented":false}],
    suggestions: [],
    placed: [],
    failures: []
  },
  {
    name: "suggestion spanning the end of the first paragraph into the stripped second",
    paragraphs: [{"text":"uno","indented":false},{"text":"dos","indented":false}],
    suggestions: [{"id":"s1","context":"uno dos","anchor":"uno dos","suggestedText":"","type":"track-change"}],
    placed: [],
    failures: [{"id":"s1","reason":"unsupported-paragraph-edit","message":"Los cambios entre párrafos aún no se pueden aplicar."}]
  },
]
