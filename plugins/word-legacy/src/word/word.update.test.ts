import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPackage } from '../../lib/package/package'
import { parseXml, serialize } from '../../lib/xml/xml'
import { bodyOf } from '../../lib/package/package'
import { W } from '../../lib/package/package.constants'
import { childrenW, isW } from '../../lib/dom/dom.helpers'
import { readMark, updateMark } from './word'

/** The author and date every update uses. */
const meta = { author: 'Stylistic', date: '2026-12-16T12:00:00Z' }
/** The tag of the suggestion under test. */
const TAG = 'stylistic:track-change:s1'
/** The tag of a neighbouring suggestion in the same paragraph. */
const TAG2 = 'stylistic:track-change:s2'

/** Wraps content in a tagged hidden content control. */
function sdt(tag: string, inner: string): string {
  return '<w:sdt><w:sdtPr><w:tag w:val="' + tag + '"/></w:sdtPr><w:sdtContent>' + inner + '</w:sdtContent></w:sdt>'
}

/** Extracts one control's XML from a package. */
function sdtXmlFrom(packageXml: string, tag: string): string {
  const body = bodyOf(packageXml)
  const sdts = body.getElementsByTagNameNS(W, 'sdt')
  for (let i = 0; i < sdts.length; i++) {
    const candidate = sdts[i] as Element
    const props = childrenW(candidate, 'sdtPr')[0]
    const tagNode = props ? childrenW(props, 'tag')[0] : undefined
    if (tagNode && (tagNode.getAttributeNS(W, 'val') || tagNode.getAttribute('w:val')) === tag) {
      return serialize(candidate)
    }
  }
  throw new Error('No sdt ' + tag)
}

/** Replaces one control's content inside the full package, keeping its tag. */
function replaceInPackage(fullPackage: string, tag: string, xml: string): string {
  const document = parseXml(fullPackage)
  const target = taggedControl(document, tag)
  if (!target) throw new Error('No content control ' + tag)
  const content = childrenW(target, 'sdtContent')[0] as Element
  while (content.firstChild) content.removeChild(content.firstChild)
  const insertedP = childrenW(bodyOf(xml), 'p')[0] as Element
  for (let c = insertedP.firstChild; c; c = c.nextSibling) {
    if (!isW(c, 'pPr')) content.appendChild(document.importNode(c, true))
  }
  const body = document.getElementsByTagNameNS(W, 'body')[0] as Element
  return fullPackage.replace(/<w:document[\s\S]*<\/w:document>/, '<w:document xmlns:w="' + W + '" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">' + serialize(body) + '</w:document>')
}

/** The control with the given tag inside a parsed document. */
function taggedControl(document: Document, tag: string): Element | undefined {
  const sdts = document.getElementsByTagNameNS(W, 'sdt')
  for (let s = 0; s < sdts.length; s++) {
    const node = sdts[s] as Element
    const p = childrenW(node, 'sdtPr')[0]
    const t = p ? childrenW(p, 'tag')[0] : undefined
    if (t && (t.getAttributeNS(W, 'val') || t.getAttribute('w:val')) === tag) return node
  }
  return undefined
}

/** A Word fake with a body package and content controls that keep their tags when their content is replaced. */
function fakeWord(bodyPackage: string) {
  let fullPackage = bodyPackage
  const inserted: string[] = []
  function controlPackageOf(tag: string): string {
    return buildPackage(sdtXmlFrom(fullPackage, tag))
  }
  const controlItems = function () {
    const out: { tag: string; getOoxml: () => { value: string }; insertOoxml: (xml: string) => void }[] = []
    const body = bodyOf(fullPackage)
    const sdts = body.getElementsByTagNameNS(W, 'sdt')
    for (let i = 0; i < sdts.length; i++) {
      const candidate = sdts[i] as Element
      const props = childrenW(candidate, 'sdtPr')[0]
      const tagNode = props ? childrenW(props, 'tag')[0] : undefined
      const tag = tagNode ? tagNode.getAttributeNS(W, 'val') || tagNode.getAttribute('w:val') || '' : ''
      if (!tag) continue
      out.push({
        tag: tag,
        getOoxml: function () { return { value: controlPackageOf(tag) } },
        insertOoxml: function (xml: string) {
          inserted.push(xml)
          fullPackage = replaceInPackage(fullPackage, tag, xml)
        }
      })
    }
    return out
  }
  return {
    inserted: inserted,
    package: function () { return fullPackage },
    Word: {
      run: function (callback: (context: unknown) => Promise<unknown>) {
        const items = controlItems()
        const context = {
          document: {
            contentControls: { items: items },
            body: { getOoxml: function () { return { value: fullPackage } } }
          },
          load: function () {},
          sync: function () { return Promise.resolve() }
        }
        return callback(context)
      }
    }
  }
}

afterEach(function () {
  vi.unstubAllGlobals()
})

describe('readMark', () => {
  it('reads the mark from its OOXML, keeping trailing spaces, bold, italics and comment markers', async function () {
    const inner =
      '<w:commentRangeStart w:id="0"/>' +
      '<w:del w:id="1" w:author="Stylistic"><w:r><w:rPr><w:b/></w:rPr><w:delText xml:space="preserve">perro </w:delText></w:r></w:del>' +
      '<w:ins w:id="2" w:author="Stylistic"><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">gato </w:t></w:r></w:ins>' +
      '<w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r>'
    const body = buildPackage('<w:r><w:t xml:space="preserve">El </w:t></w:r>' + sdt(TAG, inner) + '<w:r><w:t xml:space="preserve"> corre.</w:t></w:r>')
    const word = fakeWord(body)
    // Word's paragraph.text carries U+0005 for the comment and leaves deleted text out; readMark must not use it.
    vi.stubGlobal('Word', {
      run: function (callback: (context: unknown) => Promise<unknown>) {
        const items = word.Word.run(function () { return Promise.resolve([]) })
        void items
        const context = {
          document: {
            contentControls: { items: [{ tag: TAG, getOoxml: function () { return { value: buildPackage(sdt(TAG, inner)) } } }] },
            body: {
              getOoxml: function () { return { value: body } },
              paragraphs: { items: [{ text: 'El \u0005 corre.' }] }
            }
          },
          load: function () {},
          sync: function () { return Promise.resolve() }
        }
        return callback(context)
      }
    })
    const reading = await readMark(TAG, { paragraph: 0, text: 'perro ', occurrence: 0, occurrences: 1 }, false)
    expect(reading.present).toBe(true)
    expect(reading.proposal).toBe('gato ')
    expect(reading.originalText).toBe('perro ')
    expect(reading.hasComment).toBe(true)
  })

  it('calls a missing mark intact with a trailing space, an extra empty final paragraph and a comment reference', async function () {
    const bodyXml =
      '<w:p><w:r><w:t xml:space="preserve">El </w:t></w:r>' +
      '<w:del w:id="1"><w:r><w:delText xml:space="preserve">perro </w:delText></w:r></w:del>' +
      '<w:commentRangeStart w:id="0"/><w:r><w:t xml:space="preserve">grande</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r>' +
      '<w:r><w:t xml:space="preserve"> corre.</w:t></w:r></w:p><w:p/>'
    const packageXml = '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage"><pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData><w:document xmlns:w="' + W + '"><w:body>' + bodyXml + '</w:body></w:document></pkg:xmlData></pkg:part></pkg:package>'
    vi.stubGlobal('Word', {
      run: function (callback: (context: unknown) => Promise<unknown>) {
        const context = {
          document: {
            contentControls: { items: [] },
            body: { getOoxml: function () { return { value: packageXml } } }
          },
          load: function () {},
          sync: function () { return Promise.resolve() }
        }
        return callback(context)
      }
    })
    const intact = await readMark(TAG, { paragraph: 0, text: 'perro ', occurrence: 0, occurrences: 1 }, false)
    expect(intact.present).toBe(false)
    expect(intact.original).toBe('intact')
    const changed = await readMark(TAG, { paragraph: 0, text: 'oveja ', occurrence: 0, occurrences: 1 }, false)
    expect(changed.original).toBe('changed')
    const unknown = await readMark(TAG, { paragraph: 3, text: 'perro ', occurrence: 0, occurrences: 1 }, false)
    expect(unknown.original).toBe('unknown')
  })
})

describe('updateMark', () => {
  it('keeps bold and italics, the comment, the same tag and a neighbour suggestion in the same paragraph', async function () {
    const original =
      '<w:r><w:t xml:space="preserve">El </w:t></w:r>' +
      '<w:r><w:rPr><w:b/></w:rPr><w:t>perro</w:t></w:r>' +
      '<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> corre.</w:t></w:r>'
    const s1Inner =
      '<w:commentRangeStart w:id="0"/>' +
      '<w:del w:id="1" w:author="Stylistic"><w:r><w:rPr><w:b/></w:rPr><w:delText>perro</w:delText></w:r></w:del>' +
      '<w:ins w:id="2" w:author="Stylistic"><w:r><w:t>gato</w:t></w:r></w:ins>' +
      '<w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r>'
    const s2Inner =
      '<w:del w:id="3" w:author="Stylistic"><w:r><w:delText>corre</w:delText></w:r></w:del>' +
      '<w:ins w:id="4" w:author="Stylistic"><w:r><w:t>trotaba</w:t></w:r></w:ins>'
    const body = buildPackage(sdt(TAG, s1Inner) + sdt(TAG2, s2Inner) + original)
    const word = fakeWord(body)
    vi.stubGlobal('Word', word.Word)
    await updateMark(TAG, { paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 }, { kind: 'replace', text: 'nuevo', comment: '[estilo]\nPorque sí', tag: TAG }, meta)
    expect(word.inserted.length).toBe(1)
    expect(word.inserted[0]).toContain('Porque sí')
    const after = await readMark(TAG, { paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 }, false)
    expect(after.present).toBe(true)
    expect(after.proposal).toBe('nuevo')
    expect(after.originalText).toBe('perro')
    expect(after.hasComment).toBe(true)
    expect(word.package()).toContain('<w:b/>')
    expect(word.package()).toContain('<w:i/>')
    expect(word.package()).toContain('w:val="' + TAG2 + '"')
    expect(word.package()).toContain('trotaba')
  })
})
