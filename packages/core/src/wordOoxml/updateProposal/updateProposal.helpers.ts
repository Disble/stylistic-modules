import { childrenW, isElement, isW } from '../dom/dom.helpers'
import { textOf } from '../resolve/resolve.helpers'
import { UnsupportedContent } from '../unsupportedContent/unsupportedContent'
import { serialize } from '../xml/xml'
import { escapeAttribute } from '../xml/xml.helpers'

/** Whether an element is a custom XML insertion-range marker. */
function isCustomXmlRangeMarker(node: Node): boolean {
  return isW(node, 'customXmlInsRangeStart') || isW(node, 'customXmlInsRangeEnd')
}

/** Whether an element is a tracked revision that settling would change. */
function isRevisionElement(el: Element): boolean {
  return (
    isW(el, 'ins') ||
    isW(el, 'del') ||
    isW(el, 'moveFrom') ||
    isW(el, 'moveTo') ||
    isW(el, 'rPrChange')
  )
}

/** Whether a tracked revision appears anywhere in the node. */
function hasRevision(node: Node): boolean {
  if (isElement(node) && isRevisionElement(node)) {
    return true
  }
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (hasRevision(c)) {
      return true
    }
  }
  return false
}

/** Refuses a revision nested in deleted text, or beside the mark, that rejecting the mark would lose. */
function refuseForeignRevision(node: Node, target: Element | undefined, deleted: boolean, inside: boolean): void {
  const within = inside || node === target
  let nested = deleted
  if (isElement(node) && isRevisionElement(node)) {
    if (deleted) {
      throw new UnsupportedContent('Unsupported tracked revision inside deleted text: ' + node.nodeName)
    }
    nested = isW(node, 'del')
    if (!within && !nested) {
      throw new UnsupportedContent(
        'Unsupported tracked revision outside the tagged replacement: ' + node.nodeName
      )
    }
  }
  for (let c = node.firstChild; c; c = c.nextSibling) {
    refuseForeignRevision(c, target, nested, within)
  }
}

/**
 * Fails closed when rebuilding the mark would lose a revision that is not its own.
 * Returns whether the mark still holds tracked revisions.
 */
export function validateTargetRevisions(scopeNodes: Node[], target: Element | undefined): boolean {
  let tracked = false
  for (let i = 0; i < scopeNodes.length; i++) {
    refuseForeignRevision(scopeNodes[i] as Node, target, false, false)
    tracked = tracked || hasRevision(scopeNodes[i] as Node)
  }
  return tracked
}

/** Text without spacing or hyphens: Word stores both in several ways, or drops them at the edges. */
function comparable(text: string): string {
  return text.replace(/[\s\u001e\u001f\u00ad\u2010\u2011-]+/g, '')
}

/** Fails closed when the recovered original holds other text, which the new mark would delete. */
export function validateOriginalText(original: Element, anchor: string): void {
  if (comparable(textOf(original)) !== comparable(anchor)) {
    throw new UnsupportedContent('Unsupported original text in the operational wrapper')
  }
}

/** The content of a mark that a new proposal replaces: paragraph children, without its properties. */
export function editableNodesOf(container: Element): Node[] {
  const nodes: Node[] = []
  for (let c = container.firstChild; c; c = c.nextSibling) {
    if (!isW(c, 'pPr')) {
      nodes.push(c)
    }
  }
  return nodes
}

/** Splits block-level wrapper content into its one paragraph and surrounding markers. */
export function blockWrapperPartsOf(
  wrapperContent: Element
): { paragraph: Element; before: Node[]; after: Node[] } | undefined {
  const paragraphs = childrenW(wrapperContent, 'p')
  if (paragraphs.length === 0) {
    return undefined
  }
  if (paragraphs.length > 1) {
    throw new UnsupportedContent(
      'Expected exactly one w:p in the operational wrapper content, found ' + paragraphs.length
    )
  }
  const paragraph = paragraphs[0] as Element
  const properties = childrenW(paragraph, 'pPr')[0]
  // The rebuilt package has no numbering or header parts, so Word could drop these references.
  const dependent = properties
    ? childrenW(properties, 'numPr')[0] || childrenW(properties, 'sectPr')[0]
    : undefined
  if (dependent) {
    throw new UnsupportedContent(
      'Unsupported paragraph property in the operational wrapper: ' + dependent.nodeName
    )
  }
  const before: Node[] = []
  const after: Node[] = []
  let seen = false
  for (let c = wrapperContent.firstChild; c; c = c.nextSibling) {
    if (c === paragraph) {
      seen = true
      continue
    }
    if (isElement(c) && !isCustomXmlRangeMarker(c)) {
      throw new UnsupportedContent(
        'Unsupported element in the operational wrapper content: ' + c.nodeName
      )
    }
    if (seen) {
      after.push(c)
    } else {
      before.push(c)
    }
  }
  return { paragraph: paragraph, before: before, after: after }
}

/** Serializes a paragraph with its attributes, properties and new inner content. */
export function preservedParagraphXml(paragraph: Element, innerXml: string): string {
  const shallow = paragraph.cloneNode(false) as Element
  const open = serialize(shallow).replace(/\/>$/, '>')
  const properties = childrenW(paragraph, 'pPr')[0]
  const propertiesXml = properties ? serialize(properties) : ''
  return open + propertiesXml + innerXml + '</' + paragraph.nodeName + '>'
}

/** Collects namespace declarations and ignorable-prefix metadata inherited by a block paragraph. */
export function inheritedRootAttributes(paragraph: Element): string {
  const seen: { [name: string]: boolean } = {
    'xmlns:w': true,
    'xmlns:w14': true,
    'xmlns:w15': true,
  }
  let out = ''
  let node: Node | null = paragraph
  while (node) {
    if (isElement(node)) {
      const el = node as Element
      const attrs = el.attributes
      for (let i = 0; i < attrs.length; i++) {
        const attr = attrs[i] as Attr
        const isNamespace = attr.name === 'xmlns' || attr.name.indexOf('xmlns:') === 0
        const isIgnorable = attr.name === 'mc:Ignorable'
        if ((!isNamespace && !isIgnorable) || seen[attr.name]) {
          continue
        }
        seen[attr.name] = true
        out += ' ' + attr.name + '="' + escapeAttribute(attr.value) + '"'
      }
      if (isW(el, 'document')) {
        break
      }
    }
    node = node.parentNode
  }
  return out
}
