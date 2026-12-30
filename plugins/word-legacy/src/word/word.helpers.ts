import { resolve } from '../../lib/resolve/resolve'
import { IDENTITY_NO_CRYPTO_MESSAGE } from '@stylistic/design'
import type { Change } from '../domain/target/target.types'
import type { InquiryDocument, InquiryDocumentPlace } from '@stylistic/core'
import { replaceTracked, commentOn, formatTracked, commentAt } from '../../lib/revise/revise'
import type { Meta } from '../../lib/revise/revise.types'
import { bodyOf } from '../../lib/package/package'
import { W } from '../../lib/package/package.constants'
import { childrenW, isElement, isW } from '../../lib/dom/dom.helpers'

/** The package that makes the change. */
export function rewrite(ooxml: string, change: Change, meta: Meta): string {
  if (change.kind === 'replace') return replaceTracked(ooxml, change.text || '', meta, change.comment)
  if (change.kind === 'comment') return commentOn(ooxml, change.comment, meta)
  return formatTracked(ooxml, change.kind, meta, change.comment)
}

// With Track Changes on, Word tracks a package we insert as the user's own edit on top of the revisions in
// it. So there the edit is a plain one and Word does the tracking, under the user's name. A comment can then
// only sit at a point: re-inserting the commented text would be tracked as a replacement.
/** Makes the change as Word's own edit, for a document with Track Changes on. */
export function byWord(range: Word.Range, change: Change, meta: Meta): void {
  let marked = range
  if (change.kind === 'replace') marked = range.insertText(change.text || '', 'Replace')
  if (change.kind === 'bold') range.font.bold = true
  if (change.kind === 'italic') range.font.italic = true
  if (change.comment) marked.insertOoxml(commentAt(change.comment, meta), 'End')
}

/** A byte as two hexadecimal digits. */
function hex(byte: number): string {
  return (byte < 16 ? '0' : '') + byte.toString(16)
}

/** A random lower-case v4 UUID; Internet Explorer 11 has `msCrypto.getRandomValues`, not `randomUUID`. */
export function newUuid(): string {
  const w = window as unknown as { crypto?: Crypto; msCrypto?: Crypto }
  const source = w.crypto || w.msCrypto
  if (!source || typeof source.getRandomValues !== 'function') {
    throw new Error(IDENTITY_NO_CRYPTO_MESSAGE)
  }
  const bytes = source.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] as number) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80
  const parts: string[] = []
  for (let i = 0; i < 16; i++) parts.push(hex(bytes[i] as number))
  return parts.slice(0, 4).join('') + '-' + parts.slice(4, 6).join('') + '-' + parts.slice(6, 8).join('') + '-' + parts.slice(8, 10).join('') + '-' + parts.slice(10, 16).join('')
}

/** Text and first matching content control found while scanning one paragraph. */
interface OriginalScan {
  text: string
  count: number
  from: number
  to: number
}

/** The tag stored in a content control's properties, when it has one. */
function contentControlTag(sdt: Element): string | undefined {
  const properties = childrenW(sdt, 'sdtPr')[0]
  if (!properties) return undefined
  const tag = childrenW(properties, 'tag')[0]
  if (!tag) return undefined
  const value = tag.getAttributeNS(W, 'val') || tag.getAttribute('w:val')
  return value || undefined
}

/** Collects the author's original text, keeping deletions and leaving out insertions. */
function scanOriginal(node: Node, tag: string, state: OriginalScan): void {
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (!isElement(child)) continue
    const element = child as Element
    if (isW(element, 'ins')) continue
    if (isW(element, 'sdt')) {
      const controlTag = contentControlTag(element)
      const content = childrenW(element, 'sdtContent')[0]
      if (controlTag === tag) {
        const start = state.text.length
        if (content) scanOriginal(content, tag, state)
        state.count++
        if (state.count === 1) {
          state.from = start
          state.to = state.text.length
        }
      } else if (content) {
        scanOriginal(content, tag, state)
      }
      continue
    }
    if (isW(element, 't') || isW(element, 'delText')) {
      state.text += element.textContent || ''
      continue
    }
    if (isW(element, 'tab')) {
      state.text += '\t'
      continue
    }
    if (isW(element, 'br') || isW(element, 'cr')) {
      state.text += '\n'
      continue
    }
    if (isW(element, 'noBreakHyphen')) {
      state.text += '‑'
      continue
    }
    scanOriginal(element, tag, state)
  }
}

/** The original paragraphs of the package and the place of the unique content control with `tag`. */
export function originalParagraphsIn(ooxml: string, tag: string): InquiryDocument {
  const body = bodyOf(ooxml)
  const found = body.getElementsByTagNameNS(W, 'p')
  const paragraphs: string[] = []
  let matches = 0
  let place: InquiryDocumentPlace | undefined
  for (let index = 0; index < found.length; index++) {
    const state: OriginalScan = { text: '', count: 0, from: 0, to: 0 }
    scanOriginal(found[index] as Element, tag, state)
    paragraphs.push(state.text)
    if (state.count > 0) {
      matches += state.count
      if (state.count === 1 && matches === 1) place = { paragraph: index, from: state.from, to: state.to }
    }
  }
  return matches === 1 && place ? { paragraphs: paragraphs, place: place } : { paragraphs: paragraphs }
}

/** The text under an element, deleting text included and inserted text left out. */
function originalTextIn(node: Element): string {
  const state: OriginalScan = { text: '', count: 0, from: 0, to: 0 }
  scanOriginal(node, '\u0000', state)
  return state.text
}

/** The text an element carries in its visible text nodes. */
function insertedTextIn(node: Element): string {
  let out = ''
  const nodes = node.getElementsByTagNameNS(W, '*')
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as Element
    if (n.localName === 't' || n.localName === 'delText') out += n.textContent || ''
  }
  if (node.localName === 't' || node.localName === 'delText') out += node.textContent || ''
  return out
}

/** The control content to read: its tagged content control when present, else the body. */
function markContainer(body: Element, tag: string): Element {
  const sdts = body.getElementsByTagNameNS(W, 'sdt')
  for (let i = 0; i < sdts.length; i++) {
    const sdt = sdts[i] as Element
    if (contentControlTag(sdt) === tag) {
      const content = childrenW(sdt, 'sdtContent')[0]
      if (content) return content
    }
  }
  return body
}

/** What the mark in a control package holds: its proposal, its original text and whether it has a comment. */
export function markReadingOf(ooxml: string, tag: string): { proposal?: string; originalText?: string; hasComment: boolean } | undefined {
  const body = bodyOf(ooxml)
  const container = markContainer(body, tag)
  const dels = container.getElementsByTagNameNS(W, 'del')
  const ins = container.getElementsByTagNameNS(W, 'ins')
  const comments = container.getElementsByTagNameNS(W, 'commentReference')
  const originalText = originalTextIn(container)
  const reading: { proposal?: string; originalText?: string; hasComment: boolean } = { originalText: originalText, hasComment: comments.length > 0 }
  if (ins.length > 0) {
    let text = ''
    for (let i = 0; i < ins.length; i++) text += insertedTextIn(ins[i] as Element)
    reading.proposal = text
  } else if (dels.length > 0) {
    reading.proposal = ''
  }
  return reading
}

/** The author's original paragraphs of a package, insertions left out and deletions included. */
function originalParagraphTexts(ooxml: string): string[] {
  const body = bodyOf(ooxml)
  const found = body.getElementsByTagNameNS(W, 'p')
  const out: string[] = []
  for (let i = 0; i < found.length; i++) out.push(originalTextIn(found[i] as Element))
  return out
}

/** Whether the original text at a target's place is still intact in a package without the mark. */
export function originalAtPlace(ooxml: string, target: { paragraph: number; text: string; occurrence: number; occurrences?: number } | undefined): 'intact' | 'changed' | 'unknown' {
  if (!target || !target.text) return 'unknown'
  const paragraphs = originalParagraphTexts(ooxml)
  if (target.paragraph < 0 || target.paragraph >= paragraphs.length) return 'unknown'
  const text = paragraphs[target.paragraph] as string
  const positions: number[] = []
  let from = 0
  let index = text.indexOf(target.text, from)
  while (index >= 0) {
    positions.push(index)
    from = index + target.text.length
    index = text.indexOf(target.text, from)
  }
  if (positions.length === 0) return 'changed'
  if (target.occurrences !== undefined && positions.length !== target.occurrences) return 'changed'
  if (target.occurrence < 0 || target.occurrence >= positions.length) return 'changed'
  return 'intact'
}

/** The package of a mark changed to a new proposal, with the original runs and any comment kept. */
export function renewedMark(controlOoxml: string, change: Change, meta: Meta): string {
  const rejected = resolve(controlOoxml, 'reject')
  return rewrite(rejected, change, { author: meta.author, date: meta.date })
}

/** The content control left under `tag`, after loading the controls of the document. */
function controlWithTag(context: Word.RequestContext, tag: string): Promise<Word.ContentControl | undefined> {
  const controls = context.document.contentControls
  context.load(controls, 'items/tag')
  return context.sync().then(function () {
    for (let i = 0; i < controls.items.length; i++) {
      const item = controls.items[i] as Word.ContentControl
      if (item.tag === tag) return item
    }
    return undefined
  })
}

/** The control under `tag` and its package read in a real sync. */
export function controlWithOoxml(context: Word.RequestContext, tag: string): Promise<{ control: Word.ContentControl; ooxml: string } | undefined> {
  return controlWithTag(context, tag).then(function (control) {
    if (!control) return undefined
    const ooxml = control.getOoxml()
    return context.sync().then(function () {
      return { control: control, ooxml: ooxml.value }
    })
  })
}
