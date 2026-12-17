import { describe, expect, it } from 'vitest'
import { splitIntoChunks } from '../chunk/chunk'
import { buildAnalysisText } from '../analysisText/analysisText'
import { addressText } from '../address/address'
import { ADDRESS_CASES, ANALYSIS_CASES, CHUNK_CASES } from './differential.fixtures'

describe('as both add-ins split before this package', () => {
  CHUNK_CASES.forEach((c) => {
    it(c.name, () => {
      const pieces = splitIntoChunks(c.text, c.maxChunkSize)
      expect(pieces.map((piece) => piece.text)).toEqual(c.texts)
      expect(pieces.map((piece) => piece.startOffset)).toEqual(c.startOffsets)
    })
  })
})

describe('as both add-ins built it before this package', () => {
  ANALYSIS_CASES.forEach((c) => {
    it(c.name, () => {
      expect(buildAnalysisText(c.paragraphs)).toEqual({ text: c.text, paragraphs: c.spans })
    })
  })
})

describe('as both add-ins addressed before this package', () => {
  ADDRESS_CASES.forEach((c) => {
    it(c.name, () => {
      const outcomes = addressText(buildAnalysisText(c.paragraphs), c.suggestions)
      const analysis = buildAnalysisText(c.paragraphs)
      const placed: unknown[] = []
      const failures: unknown[] = []
      outcomes.forEach((o, i) => {
        const id = (c.suggestions[i] as { id: string }).id
        if (o.placed) {
          const paragraph = analysis.paragraphs[o.paragraph] as { start: number }
          placed.push({
            id: id,
            paragraph: o.paragraph,
            offset: o.span.start - paragraph.start,
            length: o.span.end - o.span.start,
            targetText: analysis.text.slice(o.span.start, o.span.end)
          })
        } else {
          failures.push(o.stage ? { id: id, reason: o.reason, message: o.message, stage: o.stage } : { id: id, reason: o.reason, message: o.message })
        }
      })
      expect(placed).toEqual(c.placed)
      expect(failures).toEqual(c.failures)
    })
  })
})
