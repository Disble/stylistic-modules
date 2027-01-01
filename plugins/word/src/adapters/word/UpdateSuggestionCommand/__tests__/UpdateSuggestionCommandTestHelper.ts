import { vi } from "vitest";
import {
  W,
  bodyOf,
  buildPackage,
  childrenW,
  isW,
  parseXml,
  resolve,
  serialize,
} from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";

/** Builds one pending suggestion fixture. */
export function suggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s1",
    context: "El perro corre.",
    anchor: "perro",
    suggestedText: "gato",
    justification: "Mas preciso",
    category: "Claridad",
    severity: "medium",
    type: "track-change",
    ...overrides,
  };
}

/** Comment data exposed by the fake Word host. */
interface FakeComment {
  id: string;
  authorName: string;
  content: string;
}

/** Builds the initial OOXML of one pending replace mark, with its comment markers. */
export function pendingWrapperPackage(options: {
  suggestion: Suggestion;
  title: string;
  innerTag: string;
  comment?: FakeComment;
  withoutComment?: boolean;
  originalRPr?: string;
  beforeWrapper?: string;
  afterWrapper?: string;
  wrapperContentSuffix?: string;
}): string {
  const { suggestion: target, title, innerTag, comment } = options;
  const wrapperTag = `stylistic-operational-wrapper:${target.id}`;
  const commentStart =
    comment && !options.withoutComment ? `<w:commentRangeStart w:id="${comment.id}"/>` : "";
  const commentEnd =
    comment && !options.withoutComment
      ? `<w:commentRangeEnd w:id="${comment.id}"/><w:r><w:commentReference w:id="${comment.id}"/></w:r>`
      : "";
  const content =
    `<w:del w:id="1" w:author="Alejandro Arias" w:date="2026-12-30T10:00:00Z"><w:r>${options.originalRPr ?? ""}<w:delText>${target.anchor}</w:delText></w:r></w:del>` +
    commentStart +
    `<w:sdt><w:sdtPr><w:alias w:val="${target.anchor}"/><w:tag w:val="${innerTag}"/><w:id w:val="50"/>` +
    `<w:placeholder><w:docPart w:val="DefaultPlaceholder_-1854013440"/></w:placeholder>` +
    `<w15:appearance w15:val="hidden"/></w:sdtPr><w:sdtContent>` +
    `<w:ins w:id="2" w:author="Alejandro Arias" w:date="2026-12-30T10:00:00Z"><w:r><w:t xml:space="preserve">${target.suggestedText ?? ""}</w:t></w:r></w:ins>` +
    `</w:sdtContent></w:sdt>` +
    commentEnd +
    (options.wrapperContentSuffix ?? "");
  const wrapper =
    (options.beforeWrapper ?? "") +
    `<w:sdt><w:sdtPr><w:tag w:val="${wrapperTag}"/><w:alias w:val="${escapeAttribute(title)}"/></w:sdtPr>` +
    `<w:sdtContent>${content}</w:sdtContent></w:sdt>` +
    (options.afterWrapper ?? "");
  const comments =
    comment && !options.withoutComment
      ? [
          `<w:comment w:id="${comment.id}" w:author="${escapeAttribute(comment.authorName)}" w:date="2026-12-30T10:00:00Z"><w:p><w:r><w:t xml:space="preserve">${escapeText(comment.content)}</w:t></w:r></w:p></w:comment>`,
        ]
      : undefined;
  return buildPackage(wrapper, comments);
}

/** Builds a flat OPC package whose document body holds the given block content. */
function blockPackage(bodyXml: string, rootAttributes = ""): string {
  const pkg = "http://schemas.microsoft.com/office/2006/xmlPackage";
  const part = (name: string, contentType: string, xml: string) =>
    `<pkg:part pkg:name="${name}" pkg:contentType="${contentType}"><pkg:xmlData>${xml}</pkg:xmlData></pkg:part>`;
  return (
    `<pkg:package xmlns:pkg="${pkg}">` +
    part(
      "/_rels/.rels",
      "application/vnd.openxmlformats-package.relationships+xml",
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    ) +
    part(
      "/word/document.xml",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
      `<w:document xmlns:w="${W}" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"${rootAttributes}><w:body>${bodyXml}</w:body></w:document>`
    ) +
    `</pkg:package>`
  );
}

/** Builds the synthetic OOXML of one pending block-level replace mark wrapping a whole paragraph. */
export function pendingBlockWrapperPackage(options: {
  suggestion: Suggestion;
  title: string;
  innerTag: string;
  proposedText?: string;
  inheritedNamespace?: boolean;
}): string {
  const { suggestion: target, title, innerTag } = options;
  const wrapperTag = `stylistic-operational-wrapper:${target.id}`;
  const proposed = options.proposedText ?? target.suggestedText ?? "";
  const inheritedAttribute = options.inheritedNamespace ? ' w17:flag="kept"' : "";
  const inheritedProperty = options.inheritedNamespace ? "<w17:mark/>" : "";
  const paragraph =
    `<w:p${inheritedAttribute} w14:paraId="47F97D83" w14:textId="77777777" w:rsidR="00917A72" w:rsidRDefault="00D701F3">` +
    `<w:pPr><w:ind w:left="720"/>${inheritedProperty}</w:pPr>` +
    `<w:customXmlInsRangeStart w:id="11" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/>` +
    `<w:sdt><w:sdtPr><w:alias w:val="${escapeAttribute(target.anchor)}"/><w:tag w:val="${escapeAttribute(innerTag)}"/><w:id w:val="50"/>` +
    `<w:placeholder><w:docPart w:val="DefaultPlaceholder_-1854013440"/></w:placeholder>` +
    `<w15:appearance w15:val="hidden"/></w:sdtPr><w:sdtContent>` +
    `<w:customXmlInsRangeEnd w:id="12"/>` +
    `<w:ins w:id="3" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escapeText(proposed)}</w:t></w:r></w:ins>` +
    `<w:customXmlInsRangeStart w:id="14" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/>` +
    `</w:sdtContent></w:sdt>` +
    `<w:customXmlInsRangeEnd w:id="15"/>` +
    `<w:del w:id="5" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"><w:r><w:rPr><w:b/></w:rPr><w:delText>${escapeText(target.anchor)}</w:delText></w:r></w:del>` +
    `</w:p>`;
  const wrapperContent =
    `<w:customXmlInsRangeEnd w:id="10"/>` +
    paragraph +
    `<w:customXmlInsRangeStart w:id="16" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/>`;
  const wrapper =
    `<w:sdt><w:sdtPr><w:tag w:val="${wrapperTag}"/><w:alias w:val="${escapeAttribute(title)}"/></w:sdtPr>` +
    `<w:sdtContent>${wrapperContent}</w:sdtContent></w:sdt>`;
  const rootAttributes = options.inheritedNamespace
    ? ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w17="urn:test:w17" mc:Ignorable="w14 w15 w17"'
    : "";
  return blockPackage(wrapper, rootAttributes);
}

/** Minimal XML text escaping for fixture construction. */
function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Minimal XML attribute escaping for fixture construction. */
function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

/** Finds the wrapper content control with one exact tag. */
function findWrapper(doc: Document, tag: string): Element {
  const sdts = doc.getElementsByTagNameNS(W, "sdt");
  for (let i = 0; i < sdts.length; i++) {
    const sdt = sdts[i] as Element;
    const props = childrenW(sdt, "sdtPr")[0];
    const tagNode = props ? childrenW(props, "tag")[0] : undefined;
    if (tagNode && (tagNode.getAttributeNS(W, "val") || tagNode.getAttribute("w:val")) === tag) {
      return sdt;
    }
  }
  throw new Error("No wrapper " + tag);
}

/** Appends the element children of one node into a target document node. */
function appendImportedElements(doc: Document, target: Node, source: Node): void {
  for (let child = source.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 1) {
      target.appendChild(doc.importNode(child as Element, true));
    }
  }
}

/** Replaces one wrapper's content in a full flat package. */
function replaceWrapperContent(packageXml: string, tag: string, inserted: string): string {
  const doc = parseXml(packageXml);
  const wrapper = findWrapper(doc, tag);
  const content = childrenW(wrapper, "sdtContent")[0];
  if (!content) throw new Error("No wrapper content");
  const blockWrapper = childrenW(content, "p").length > 0;
  while (content.firstChild) content.removeChild(content.firstChild);
  const insertedBody = bodyOf(inserted);
  if (blockWrapper) {
    appendImportedElements(doc, content, insertedBody);
  } else {
    const insertedParagraph = childrenW(insertedBody, "p")[0];
    if (!insertedParagraph) throw new Error("No inserted paragraph");
    appendImportedElements(doc, content, insertedParagraph);
  }
  const body = doc.getElementsByTagNameNS(W, "body")[0] as Element;
  return packageXml.replace(
    /<w:document[\s\S]*<\/w:document>/,
    `<w:document xmlns:w="${W}" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">${serialize(body)}</w:document>`
  );
}

/** Flattens the inner tagged control so the legacy resolver can settle the mark for text assertions. */
function flattenInner(content: Element, innerTag: string): void {
  const kids: Element[] = [];
  for (let node = content.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 1) {
      kids.push(node as Element);
    }
  }
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i] as Element;
    if (isW(child, "sdt")) {
      const props = childrenW(child, "sdtPr")[0];
      const tag = props ? childrenW(props, "tag")[0] : undefined;
      const value = tag ? tag.getAttributeNS(W, "val") || tag.getAttribute("w:val") : "";
      if (value === innerTag) {
        const inner = childrenW(child, "sdtContent")[0];
        const parent = child.parentNode as Node;
        if (inner) {
          while (inner.firstChild) parent.insertBefore(inner.firstChild, child);
        }
        parent.removeChild(child);
        continue;
      }
    }
    flattenInner(child, innerTag);
  }
}

/** Extracts all visible text from settled OOXML. */
function visibleText(packageXml: string): string {
  const body = bodyOf(packageXml);
  const texts = body.getElementsByTagNameNS(W, "t");
  let out = "";
  for (let i = 0; i < texts.length; i++) out += texts[i].textContent || "";
  return out;
}

/** Resolves the current wrapper content as Word would after accept/reject. */
export function resolvedPackage(
  packageXml: string,
  suggestion: Suggestion,
  action: "accept" | "reject"
): string {
  const wrapperTag = `stylistic-operational-wrapper:${suggestion.id}`;
  const innerTag = `stylistic:track-change:${suggestion.id}`;
  const doc = parseXml(packageXml);
  const wrapper = findWrapper(doc, wrapperTag);
  const content = childrenW(wrapper, "sdtContent")[0] as Element;
  flattenInner(content, innerTag);
  const blockParagraph = childrenW(content, "p")[0];
  if (blockParagraph) {
    return resolve(blockPackage(serialize(blockParagraph)), action);
  }
  let inner = "";
  for (let c = content.firstChild; c; c = c.nextSibling) inner += serialize(c);
  return resolve(buildPackage(inner), action);
}

/** Resolves the current wrapper content as Word would after accept/reject. */
export function resolvedText(
  packageXml: string,
  suggestion: Suggestion,
  action: "accept" | "reject"
): string {
  return visibleText(resolvedPackage(packageXml, suggestion, action));
}

/** Document part returned by real Word for the synthetic wrapper package. */
const REAL_WORD_DOCUMENT_PART =
  '<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData><w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex" xmlns:cx1="http://schemas.microsoft.com/office/drawing/2015/9/8/chartex" xmlns:cx2="http://schemas.microsoft.com/office/drawing/2015/10/21/chartex" xmlns:cx3="http://schemas.microsoft.com/office/drawing/2016/5/9/chartex" xmlns:cx4="http://schemas.microsoft.com/office/drawing/2016/5/10/chartex" xmlns:cx5="http://schemas.microsoft.com/office/drawing/2016/5/11/chartex" xmlns:cx6="http://schemas.microsoft.com/office/drawing/2016/5/12/chartex" xmlns:cx7="http://schemas.microsoft.com/office/drawing/2016/5/13/chartex" xmlns:cx8="http://schemas.microsoft.com/office/drawing/2016/5/14/chartex" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:aink="http://schemas.microsoft.com/office/drawing/2016/ink" xmlns:am3d="http://schemas.microsoft.com/office/drawing/2017/model3d" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:oel="http://schemas.microsoft.com/office/2019/extlst" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex" xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid" xmlns:w16="http://schemas.microsoft.com/office/word/2018/wordml" xmlns:w16du="http://schemas.microsoft.com/office/word/2023/wordml/word16du" xmlns:w16sdtdh="http://schemas.microsoft.com/office/word/2020/wordml/sdtdatahash" xmlns:w16sdtfl="http://schemas.microsoft.com/office/word/2024/wordml/sdtformatlock" xmlns:w16se="http://schemas.microsoft.com/office/word/2015/wordml/symex" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" mc:Ignorable="w14 w15 w16se w16cid w16 w16cex w16sdtdh w16sdtfl w16du wp14"><w:body><w:p w14:paraId="47F97D83" w14:textId="77777777" w:rsidR="00917A72" w:rsidRDefault="00D701F3"><w:customXmlInsRangeStart w:id="0" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/><w:sdt><w:sdtPr><w:alias w:val="stylistic-meta-v2:{&quot;version&quot;:&quot;operational-wrapper-v1&quot;,&quot;suggestionId&quot;:&quot;probe000000000001&quot;,&quot;insertedSideRef&quot;:{&quot;kind&quot;:&quot;content-control&quot;,&quot;role&quot;:&quot;inserted-side&quot;,&quot;value&quot;:&quot;stylistic:track-change:probe000000000001&quot;},&quot;deletedSideRef&quot;:{&quot;kind&quot;:&quot;anchor&quot;,&quot;role&quot;:&quot;deleted-side&quot;,&quot;value&quot;:&quot;old phrase&quot;},&quot;anchorRef&quot;:{&quot;kind&quot;:&quot;anchor&quot;,&quot;role&quot;:&quot;operational-anchor&quot;,&quot;value&quot;:&quot;WORDPROBE Alpha old phrase and beta second cup stay.&quot;},&quot;groupId&quot;:&quot;probe000000000001&quot;,&quot;groupIndex&quot;:0,&quot;groupSize&quot;:1}"/><w:tag w:val="stylistic-operational-wrapper:probe000000000001"/><w:id w:val="-1083757801"/><w:placeholder><w:docPart w:val="8A96D624A19048F99B6109BDD9E1B8AA"/></w:placeholder><w15:appearance w15:val="hidden"/></w:sdtPr><w:sdtContent><w:customXmlInsRangeEnd w:id="0"/><w:commentRangeStart w:id="1"/><w:customXmlInsRangeStart w:id="2" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/><w:sdt><w:sdtPr><w:alias w:val="old phrase"/><w:tag w:val="stylistic:track-change:probe000000000001"/><w:id w:val="1503849390"/><w:placeholder><w:docPart w:val="8A96D624A19048F99B6109BDD9E1B8AA"/></w:placeholder><w15:appearance w15:val="hidden"/></w:sdtPr><w:sdtContent><w:customXmlInsRangeEnd w:id="2"/><w:ins w:id="3" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z" w16du:dateUtc="2026-12-31T07:31:00Z"><w:r><w:t>first proposal</w:t></w:r></w:ins><w:customXmlInsRangeStart w:id="4" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/></w:sdtContent></w:sdt><w:customXmlInsRangeEnd w:id="4"/><w:commentRangeEnd w:id="1"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:commentReference w:id="1"/></w:r><w:del w:id="5" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z" w16du:dateUtc="2026-12-31T07:31:00Z"><w:r w:rsidDel="00EC05BC"><w:delText>old phrase</w:delText></w:r></w:del><w:customXmlInsRangeStart w:id="6" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z"/></w:sdtContent></w:sdt><w:customXmlInsRangeEnd w:id="6"/></w:p><w:sectPr w:rsidR="00917A72"><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/></w:sectPr></w:body></w:document></pkg:xmlData></pkg:part>';

/** Comments part returned by real Word for the synthetic wrapper package. */
const REAL_WORD_COMMENTS_PART =
  '<pkg:part pkg:name="/word/comments.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"><pkg:xmlData><w:comments xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex" xmlns:cx1="http://schemas.microsoft.com/office/drawing/2015/9/8/chartex" xmlns:cx2="http://schemas.microsoft.com/office/drawing/2015/10/21/chartex" xmlns:cx3="http://schemas.microsoft.com/office/drawing/2016/5/9/chartex" xmlns:cx4="http://schemas.microsoft.com/office/drawing/2016/5/10/chartex" xmlns:cx5="http://schemas.microsoft.com/office/drawing/2016/5/11/chartex" xmlns:cx6="http://schemas.microsoft.com/office/drawing/2016/5/12/chartex" xmlns:cx7="http://schemas.microsoft.com/office/drawing/2016/5/13/chartex" xmlns:cx8="http://schemas.microsoft.com/office/drawing/2016/5/14/chartex" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:aink="http://schemas.microsoft.com/office/drawing/2016/ink" xmlns:am3d="http://schemas.microsoft.com/office/drawing/2017/model3d" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:oel="http://schemas.microsoft.com/office/2019/extlst" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex" xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid" xmlns:w16="http://schemas.microsoft.com/office/word/2018/wordml" xmlns:w16du="http://schemas.microsoft.com/office/word/2023/wordml/word16du" xmlns:w16sdtdh="http://schemas.microsoft.com/office/word/2020/wordml/sdtdatahash" xmlns:w16sdtfl="http://schemas.microsoft.com/office/word/2024/wordml/sdtformatlock" xmlns:w16se="http://schemas.microsoft.com/office/word/2015/wordml/symex" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" mc:Ignorable="w14 w15 w16se w16cid w16 w16cex w16sdtdh w16sdtfl w16du wp14"><w:comment w:id="1" w:author="Alejandro Arias" w:date="2026-12-31T02:31:00Z" w:initials="AA"><w:p w14:paraId="550DAA2D" w14:textId="77777777" w:rsidR="00D701F3" w:rsidRDefault="00D701F3"><w:pPr><w:pStyle w:val="CommentText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r><w:r><w:t>[Lab]</w:t></w:r></w:p><w:p w14:paraId="3CA34143" w14:textId="08466D86" w:rsidR="00D701F3" w:rsidRDefault="00D701F3"><w:pPr><w:pStyle w:val="CommentText"/></w:pPr><w:r><w:t>Cuesta $$5 y $&amp; más</w:t></w:r></w:p></w:comment></w:comments></pkg:xmlData></pkg:part>';

/** Real Word 16.0.20625 wrapper package returned for synthetic suggestion probe000000000001. */
export function realWordSyntheticPackage(): string {
  return (
    '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">' +
    REAL_WORD_DOCUMENT_PART +
    REAL_WORD_COMMENTS_PART +
    "</pkg:package>"
  );
}

/** Real suggestion fixture matching the synthetic Word package. */
export const REAL_WORD_SYNTHETIC_SUGGESTION: Suggestion = {
  id: "probe000000000001",
  context: "WORDPROBE Alpha old phrase and beta second cup stay.",
  anchor: "old phrase",
  suggestedText: "first proposal",
  justification: "Synthetic.",
  category: "Lab",
  severity: "low",
  type: "track-change",
};

/** Synthetic Word host recording one wrapper mutation and its tracking mode. */
export function createFakeWord(options: {
  suggestion: Suggestion;
  packageXml: string;
  title: string;
  mode?: "off" | "trackAll" | "trackMine";
  comments?: FakeComment[];
  failWrite?: boolean;
  missingWrapper?: boolean;
}) {
  const tag = `stylistic-operational-wrapper:${options.suggestion.id}`;
  const innerTag = `stylistic:track-change:${options.suggestion.id}`;
  let packageXml = options.packageXml;
  let title = options.title;
  let mode = options.mode ?? "trackAll";
  const operations: string[] = [];
  const insertedPackages: string[] = [];
  const comments = options.comments ?? [];
  let failWrite = options.failWrite ?? false;
  let pendingPackage: string | null = null;
  let pendingTitle: string | null = null;

  const wrapper = {
    tag,
    get title() {
      return title;
    },
    set title(value: string) {
      pendingTitle = value;
      operations.push("title");
    },
    load: vi.fn(),
    getOoxml: vi.fn(() => ({ value: packageXml })),
    insertOoxml: vi.fn((xml: string) => {
      operations.push(`insert:${mode}`);
      insertedPackages.push(xml);
      pendingPackage = xml;
    }),
  };

  const commentsCollection = {
    items: comments,
    load: vi.fn(),
  };

  const context = {
    document: {
      load: vi.fn(),
      get changeTrackingMode() {
        return mode;
      },
      set changeTrackingMode(value: "off" | "trackAll" | "trackMine") {
        mode = value;
        operations.push(`mode:${value}`);
      },
      contentControls: {
        load: vi.fn(),
        get items() {
          return [wrapper];
        },
        getByTag: vi.fn((requested: string) => ({
          load: vi.fn(),
          items: requested === tag && !options.missingWrapper ? [wrapper] : [],
        })),
      },
      body: {
        getComments: vi.fn(() => commentsCollection),
      },
    },
    sync: vi.fn(async () => {
      if (pendingPackage !== null) {
        if (failWrite) {
          pendingPackage = null;
          pendingTitle = null;
          throw new Error("host write failed");
        }
        packageXml = replaceWrapperContent(packageXml, tag, pendingPackage);
        pendingPackage = null;
        if (pendingTitle !== null) {
          title = pendingTitle;
          pendingTitle = null;
        }
      } else if (pendingTitle !== null) {
        title = pendingTitle;
        pendingTitle = null;
      }
    }),
  };

  const WordMock = {
    run: vi.fn(async <T>(callback: (ctx: typeof context) => Promise<T> | T) => callback(context)),
    ChangeTrackingMode: { off: "off", trackAll: "trackAll", trackMine: "trackMine" },
    InsertLocation: { replace: "Replace" },
  };
  (globalThis as unknown as { Word: unknown }).Word = WordMock;

  return {
    context,
    wrapper,
    innerTag,
    operations,
    insertedPackages,
    package: () => packageXml,
    mode: () => mode,
    setFailWrite(value: boolean) {
      failWrite = value;
    },
    syncCount: () => context.sync.mock.calls.length,
  };
}
