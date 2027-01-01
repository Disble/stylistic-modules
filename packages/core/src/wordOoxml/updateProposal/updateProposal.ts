/// <reference lib="dom" />
import { bodyOf, buildPackage, buildPackageFromBody } from '../package/package'
import { PKG, RELS_TYPE, W } from '../package/package.constants'
import { part } from '../package/package.helpers'
import { childrenW, elementChildren, isW } from '../dom/dom.helpers'
import { resolve } from '../resolve/resolve'
import { isCommentReferenceRun } from '../resolve/resolve.helpers'
import { replaceTracked, formatTracked } from '../revise/revise'
import { parseXml, serialize } from '../xml/xml'
import { escapeAttribute } from '../xml/xml.helpers'
import { markdownFormatting } from '../../formatting/formatting'
import { UnsupportedContent } from '../unsupportedContent/unsupportedContent'
import {
  blockWrapperPartsOf,
  editableNodesOf,
  inheritedRootAttributes,
  preservedParagraphXml,
  validateOriginalText,
  validateTargetRevisions,
} from './updateProposal.helpers'
import type { Meta } from '../revise/revise.types'
import type { ProposalUpdateInput } from './updateProposal.types'

const DEFAULT_PLACEHOLDER = '<w:placeholder><w:docPart w:val="DefaultPlaceholder_-1854013440"/></w:placeholder>'

/** The tag of a content control, or an empty string. */
function tagOf(sdt: Element): string {
  const properties = childrenW(sdt, 'sdtPr')[0]
  if (!properties) {
    return ''
  }
  const tag = childrenW(properties, 'tag')[0]
  if (!tag) {
    return ''
  }
  return tag.getAttributeNS(W, 'val') || tag.getAttribute('w:val') || ''
}

/** Finds the first content control with the given tag. */
function findTaggedSdt(node: Node, tag: string): Element | undefined {
  const kids = elementChildren(node)
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i] as Element
    if (isW(child, 'sdt') && tagOf(child) === tag) {
      return child
    }
    const nested = findTaggedSdt(child, tag)
    if (nested) {
      return nested
    }
  }
  return undefined
}

/** Removes the inner content control and keeps its content in place. */
function flattenTaggedSdt(parent: Node, tag: string): void {
  const kids = elementChildren(parent)
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i] as Element
    if (isW(child, 'sdt') && tagOf(child) === tag) {
      const content = childrenW(child, 'sdtContent')[0]
      if (!content) {
        throw new UnsupportedContent('The inner control has no w:sdtContent')
      }
      const holder = child.parentNode as Node
      while (content.firstChild) {
        holder.insertBefore(content.firstChild, child)
      }
      holder.removeChild(child)
      continue
    }
    flattenTaggedSdt(child, tag)
  }
}

/** Removes comment markers from the content and keeps them in document order. */
function takeCommentMarkers(parent: Node, markers: Element[]): void {
  const kids = elementChildren(parent)
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i] as Element
    if (
      isW(child, 'commentRangeStart') ||
      isW(child, 'commentRangeEnd') ||
      isCommentReferenceRun(child)
    ) {
      parent.removeChild(child)
      markers.push(child)
      continue
    }
    takeCommentMarkers(child, markers)
  }
}

/** Finds the first revision of one kind in document order, except those of the paragraph mark. */
function firstRevisionOf(node: Node, names: string[]): Element | null {
  const kids = elementChildren(node)
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i] as Element
    if (isW(child, 'pPr')) {
      continue
    }
    if (names.indexOf(child.localName) >= 0 && isW(child, child.localName)) {
      return child
    }
    const nested = firstRevisionOf(child, names)
    if (nested) {
      return nested
    }
  }
  return null
}

/** Reads the author and date of the old mark, preferring the deleted original side. */
function firstMeta(node: Node): Meta | null {
  const found = firstRevisionOf(node, ['del', 'rPrChange', 'ins'])
  if (!found) {
    return null
  }
  const author = found.getAttributeNS(W, 'author') || found.getAttribute('w:author') || ''
  if (author.length === 0) {
    return null
  }
  return {
    author,
    date: found.getAttributeNS(W, 'date') || found.getAttribute('w:date') || new Date().toISOString()
  }
}

/** The largest numeric revision id in the old mark, or zero. */
function highestId(node: Node): number {
  let highest = 0
  const all = node.nodeType === 1 ? (node as Element).getElementsByTagNameNS(W, '*') : []
  for (let i = 0; i < all.length; i++) {
    const el = all[i] as Element
    const raw = el.getAttributeNS(W, 'id') || el.getAttribute('w:id') || ''
    if (/^[0-9]+$/.test(raw)) {
      const value = parseInt(raw, 10)
      if (value > highest) {
        highest = value
      }
    }
  }
  return highest
}

/** Gives every revision in the generated change fresh ids and returns the next free id. */
function renumberRevisions(changeP: Element, start: number): number {
  const all = changeP.getElementsByTagNameNS(W, '*')
  let next = start
  for (let i = 0; i < all.length; i++) {
    const el = all[i] as Element
    if (isW(el, 'ins') || isW(el, 'del') || isW(el, 'rPrChange')) {
      el.setAttributeNS(W, 'w:id', String(next))
      next++
    }
  }
  return next
}

/** Serializes a list of nodes as XML. */
function serializeAll(nodes: Node[]): string {
  let out = ''
  for (let i = 0; i < nodes.length; i++) {
    out += serialize(nodes[i] as Node)
  }
  return out
}

/** Builds the hidden inner content control with its stable tag. */
function innerControl(innerXml: string, input: ProposalUpdateInput, placeholder: string, id: number): string {
  return (
    '<w:sdt><w:sdtPr>' +
    '<w:alias w:val="' + escapeAttribute(input.anchor) + '"/>' +
    '<w:tag w:val="' + escapeAttribute(input.innerTag) + '"/>' +
    '<w:id w:val="' + id + '"/>' +
    placeholder +
    '<w15:appearance w15:val="hidden"/>' +
    '</w:sdtPr><w:sdtContent>' + innerXml + '</w:sdtContent></w:sdt>'
  )
}

/** Copies the wrapper package's comments part, keeping only comments referenced by the markers. */
function copiedCommentsPart(doc: Document, ids: string[]): string | undefined {
  if (ids.length === 0) {
    return undefined
  }
  const parts = doc.getElementsByTagNameNS(PKG, 'part')
  for (let i = 0; i < parts.length; i++) {
    const partEl = parts[i] as Element
    if (partEl.getAttributeNS(PKG, 'name') !== '/word/comments.xml') {
      continue
    }
    const kids = elementChildren(partEl)
    let xmlData: Element | undefined
    for (let j = 0; j < kids.length; j++) {
      const kid = kids[j] as Element
      if (kid.localName === 'xmlData') {
        xmlData = kid
        break
      }
    }
    if (!xmlData) {
      return serialize(partEl)
    }
    const root = elementChildren(xmlData)[0]
    if (!root) {
      return serialize(partEl)
    }
    const kept = root.cloneNode(true) as Element
    const comments = elementChildren(kept)
    for (let j = 0; j < comments.length; j++) {
      const comment = comments[j] as Element
      if (!isW(comment, 'comment')) {
        continue
      }
      const id = comment.getAttributeNS(W, 'id') || comment.getAttribute('w:id') || ''
      if (ids.indexOf(id) < 0) {
        kept.removeChild(comment)
      }
    }
    const contentType =
      partEl.getAttributeNS(PKG, 'contentType') ||
      'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml'
    return part('/word/comments.xml', contentType, serialize(kept))
  }
  return undefined
}

/** Adds the comments relationship and the copied comments part to the rebuilt package. */
function withCommentsPart(base: string, commentsPart: string): string {
  const rels = part(
    '/word/_rels/document.xml.rels',
    RELS_TYPE,
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>'
  )
  return base
    .replace('<pkg:part pkg:name="/word/document.xml"', function () {
      return rels + '<pkg:part pkg:name="/word/document.xml"'
    })
    .replace('</pkg:package>', function () {
      return commentsPart + '</pkg:package>'
    })
}

/** Collects the unique comment ids referenced by the markers. */
function markerCommentIds(markers: Element[]): string[] {
  const ids: string[] = []
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i] as Element
    if (isW(marker, 'commentRangeStart') || isW(marker, 'commentRangeEnd')) {
      const id = marker.getAttributeNS(W, 'id') || marker.getAttribute('w:id') || ''
      if (id.length > 0 && ids.indexOf(id) < 0) {
        ids.push(id)
      }
    } else {
      const refs = marker.getElementsByTagNameNS(W, 'commentReference')
      for (let j = 0; j < refs.length; j++) {
        const ref = refs[j] as Element
        const id = ref.getAttributeNS(W, 'id') || ref.getAttribute('w:id') || ''
        if (id.length > 0 && ids.indexOf(id) < 0) {
          ids.push(id)
        }
      }
    }
  }
  return ids
}

/** Removes attributes Word 16 duplicates that break strict XML parsing. */
function readableWrapperXml(ooxml: string): string {
  return ooxml.replace(/\s+w16du:[A-Za-z0-9_.:-]+="[^"]*"/g, '')
}

/** Package without boundary custom XML markers plus their exact serialized XML. */
interface BoundaryMarkers {
  packageXml: string
  leading: string[]
  trailing: string[]
}

/** Removes Word-injected custom XML insertion-range markers only when they sit outside all runs. */
function extractBoundaryCustomXmlMarkers(packageXml: string): BoundaryMarkers {
  const unchanged: BoundaryMarkers = { packageXml, leading: [], trailing: [] }
  const body = bodyOf(packageXml)
  const paragraphs = childrenW(body, 'p')
  if (paragraphs.length !== 1) {
    return unchanged
  }
  const p = paragraphs[0] as Element
  const children = elementChildren(p)
  let firstRun = -1
  let lastRun = -1
  for (let i = 0; i < children.length; i++) {
    if (isW(children[i] as Element, 'r')) {
      if (firstRun < 0) {
        firstRun = i
      }
      lastRun = i
    }
  }
  if (firstRun < 0) {
    return unchanged
  }
  const leading: Element[] = []
  const trailing: Element[] = []
  for (let i = 0; i < children.length; i++) {
    const child = children[i] as Element
    if (!isW(child, 'customXmlInsRangeStart') && !isW(child, 'customXmlInsRangeEnd')) {
      continue
    }
    if (i < firstRun) {
      leading.push(child)
    } else if (i > lastRun) {
      trailing.push(child)
    } else {
      throw new UnsupportedContent(
        'Unsupported custom XML range marker inside edited content: ' + child.nodeName
      )
    }
  }
  if (leading.length === 0 && trailing.length === 0) {
    return unchanged
  }
  for (let i = 0; i < leading.length; i++) {
    p.removeChild(leading[i] as Element)
  }
  for (let i = 0; i < trailing.length; i++) {
    p.removeChild(trailing[i] as Element)
  }
  let inner = ''
  for (let c = p.firstChild; c; c = c.nextSibling) {
    inner += serialize(c)
  }
  return {
    packageXml: buildPackage(inner),
    leading: leading.map((marker) => serialize(marker)),
    trailing: trailing.map((marker) => serialize(marker)),
  }
}

/**
 * Rebuilds the content of one operational wrapper for a new proposal in a single package:
 * the old mark gives the original text, then the legacy revise engine writes exactly one new mark.
 */
export function updatedProposalPackage(wrapperOoxml: string, input: ProposalUpdateInput): string {
  const doc = parseXml(readableWrapperXml(wrapperOoxml))
  const wrapper = findTaggedSdt(doc.documentElement, input.wrapperTag)
  if (!wrapper) {
    throw new UnsupportedContent('The operational wrapper was not found in its document XML')
  }
  const wrapperContent = childrenW(wrapper, 'sdtContent')[0]
  if (!wrapperContent) {
    throw new UnsupportedContent('The operational wrapper has no w:sdtContent')
  }

  const inner = findTaggedSdt(wrapperContent, input.innerTag)
  let placeholder = DEFAULT_PLACEHOLDER
  if (inner) {
    const properties = childrenW(inner, 'sdtPr')[0]
    const currentPlaceholder = properties ? childrenW(properties, 'placeholder')[0] : undefined
    if (currentPlaceholder) {
      placeholder = serialize(currentPlaceholder)
    }
  }

  const block = blockWrapperPartsOf(wrapperContent)
  const container = block ? block.paragraph : wrapperContent
  const scopeNodes = editableNodesOf(container)
  const tracked = validateTargetRevisions(scopeNodes, inner)

  const meta = firstMeta(wrapperContent) || { author: 'Stylistic', date: new Date().toISOString() }
  const maxId = highestId(wrapperContent)
  const markers: Element[] = []
  flattenTaggedSdt(wrapperContent, input.innerTag)
  takeCommentMarkers(wrapperContent, markers)

  const content = editableNodesOf(container)
    .map((node) => serialize(node))
    .join('')
  if (content.length === 0) {
    throw new UnsupportedContent('The operational wrapper is empty')
  }
  const originalPackage = resolve(buildPackage(content), 'reject')
  if (tracked) {
    validateOriginalText(bodyOf(originalPackage), input.anchor)
  }
  const boundary = extractBoundaryCustomXmlMarkers(originalPackage)
  const formatting = markdownFormatting(input.suggestedText, input.anchor)
  const changePackage = formatting
    ? formatTracked(boundary.packageXml, formatting, { author: meta.author, date: meta.date })
    : replaceTracked(boundary.packageXml, input.suggestedText, { author: meta.author, date: meta.date })
  const changeP = childrenW(bodyOf(changePackage), 'p')[0]
  if (!changeP) {
    throw new UnsupportedContent('The revised mark has no paragraph')
  }
  let nextId = Math.max(maxId, 9000) + 1
  nextId = renumberRevisions(changeP, nextId)
  const innerId = nextId++

  const changeNodes: Element[] = []
  const changeKids = elementChildren(changeP)
  for (let i = 0; i < changeKids.length; i++) {
    changeNodes.push(changeKids[i] as Element)
  }

  let innerNodes: Element[] = changeNodes
  let outsideNodes: Element[] = []
  if (!formatting && input.suggestedText.length > 0) {
    const inserted = changeNodes.filter((node) => isW(node, 'ins'))
    if (inserted.length === 0) {
      throw new UnsupportedContent('The replacement has no inserted side')
    }
    innerNodes = inserted
    outsideNodes = changeNodes.filter((node) => !isW(node, 'ins'))
  }

  const innerSdt = innerControl(
    serializeAll(innerNodes),
    input,
    placeholder,
    innerId
  )
  const starts = markers.filter((marker) => isW(marker, 'commentRangeStart'))
  const ends = markers.filter((marker) => !isW(marker, 'commentRangeStart'))
  const finalContent =
    boundary.leading.join('') +
    serializeAll(starts) +
    innerSdt +
    serializeAll(ends) +
    serializeAll(outsideNodes) +
    boundary.trailing.join('')

  const basePackage = block
    ? buildPackageFromBody(
        serializeAll(block.before) +
          preservedParagraphXml(block.paragraph, finalContent) +
          serializeAll(block.after),
        undefined,
        inheritedRootAttributes(block.paragraph)
      )
    : buildPackage(finalContent)
  const ids = markerCommentIds(markers)
  if (ids.length === 0) {
    return basePackage
  }
  const commentsPart = copiedCommentsPart(doc, ids)
  if (!commentsPart) {
    throw new UnsupportedContent('The wrapper package has no comments part for its comment markers')
  }
  return withCommentsPart(basePackage, commentsPart)
}
