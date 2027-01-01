import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPackage } from '../../lib/package/package'
import { readInquiryDocument } from './word'

/** Synthetic card whose suggestion is a pending tracked change. */
const card = {
  id: 'abc',
  type: 'track-change' as const,
  category: 'estilo',
  context: 'El perro viejo corre.',
  anchor: 'viejo',
  justification: 'Más claro'
}

afterEach(function () {
  vi.unstubAllGlobals()
})

describe('readInquiryDocument', () => {
  it('reads the author original text of a pending tracked change and locates its content control', () => {
    const inner =
      '<w:r><w:t xml:space="preserve">El perro </w:t></w:r>' +
      '<w:sdt><w:sdtPr><w:tag w:val="stylistic:track-change:abc"/></w:sdtPr><w:sdtContent>' +
      '<w:del w:id="1"><w:r><w:delText>viejo</w:delText></w:r></w:del>' +
      '<w:ins w:id="2"><w:r><w:t>nuevo</w:t></w:r></w:ins>' +
      '</w:sdtContent></w:sdt>' +
      '<w:r><w:t xml:space="preserve"> corre.</w:t></w:r>'
    const ooxml = buildPackage(inner)
    vi.stubGlobal('Word', {
      run: vi.fn(function (callback: (context: unknown) => Promise<unknown>) {
        return callback({
          document: { body: { getOoxml: function () { return { value: ooxml } } } },
          sync: vi.fn().mockResolvedValue(undefined)
        })
      })
    })
    return readInquiryDocument(card).then(function (document) {
      expect(document).toEqual({
        paragraphs: ['El perro viejo corre.'],
        place: { paragraph: 0, from: 9, to: 14 }
      })
    })
  })
})
