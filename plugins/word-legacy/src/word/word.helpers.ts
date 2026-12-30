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