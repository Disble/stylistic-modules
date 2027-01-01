/* global Word */

import { suggestionTag } from "@stylistic/core";
import type { InquiryCard, InquiryDocument, InquiryDocumentPlace } from "@stylistic/core";
import { STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX } from "../../../infrastructure/config";
import type { SnapshotParagraph } from "../../../domain/addressing/DocumentSnapshot.types";
import { readSnapshotParagraphs } from "../WordTextSourceAdapter/WordTextSourceAdapter";
import { stripParagraphMark } from "../WordTextSourceAdapter/WordTextSourceAdapter.helpers";

/** Reads the original document paragraphs around a suggestion, without changing or selecting anything. */
export class WordInquirySourceAdapter {
  /** Returns the author's original paragraphs and the suggestion's place when its control is found. */
  async read(card: Readonly<InquiryCard>): Promise<InquiryDocument | undefined> {
    return Word.run(async (context) => {
      const paragraphs = context.document.body.paragraphs;
      const snapshot = await readSnapshotParagraphs(context, paragraphs, "Original");
      const texts = snapshot.map((paragraph) => paragraph.text);
      let place: InquiryDocumentPlace | undefined;
      try {
        place = await this.locatePlace(context, card, snapshot, paragraphs);
      } catch {
        place = undefined;
      }
      return place ? { paragraphs: texts, place } : { paragraphs: texts };
    });
  }

  /** Finds the single content control that identifies the suggestion, if there is one. */
  private async findControl(
    context: Word.RequestContext,
    card: Readonly<InquiryCard>
  ): Promise<Word.ContentControl | undefined> {
    const isComment = card.type === "comment-only";
    const primaryTag = isComment
      ? suggestionTag("comment-only", card.id)
      : `${STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX}${card.id}`;
    const fallbackTag = isComment ? undefined : suggestionTag("track-change", card.id);
    const primary = context.document.contentControls.getByTag(primaryTag);
    // eslint-disable-next-line office-addins/no-navigational-load -- Exact-tag lookup needs the matched controls before reading the suggestion range.
    primary.load("items");
    const fallback = fallbackTag
      ? context.document.contentControls.getByTag(fallbackTag)
      : undefined;
    if (fallback) {
      fallback.load("items");
    }
    await context.sync();
    const primaryItems = primary.items;
    if (primaryItems.length === 1) return primaryItems[0];
    if (primaryItems.length > 1) return undefined;
    if (!fallback) return undefined;
    const fallbackItems = fallback.items;
    return fallbackItems.length === 1 ? fallbackItems[0] : undefined;
  }

  /** Locates the suggestion by its content control tag, using original text ranges without coordinates. */
  private async locatePlace(
    context: Word.RequestContext,
    card: Readonly<InquiryCard>,
    snapshot: readonly SnapshotParagraph[],
    paragraphs: Word.ParagraphCollection
  ): Promise<InquiryDocumentPlace | undefined> {
    const control = await this.findControl(context, card);
    if (!control) return undefined;

    const range = control.getRange();
    // eslint-disable-next-line office-addins/no-navigational-load -- The suggestion range exposes its paragraph identity through the loaded paragraphs collection.
    range.load("paragraphs");
    await context.sync();
    const inParagraphs = range.paragraphs;
    inParagraphs.load("items/uniqueLocalId");
    await context.sync();
    if (inParagraphs.items.length !== 1) return undefined;
    const key = inParagraphs.items[0].uniqueLocalId;
    const index = snapshot.findIndex((entry) => entry.key === key);
    if (index < 0) return undefined;
    const wordParagraph = paragraphs.items[index];

    const beforeRange = wordParagraph.getRange("Start").expandTo(range.getRange("Start"));
    const afterRange = range.getRange("End").expandTo(wordParagraph.getRange("End"));
    const beforeReading = beforeRange.getReviewedText("Original");
    const afterReading = afterRange.getReviewedText("Original");
    await context.sync();

    const text = snapshot[index].text;
    const from = stripParagraphMark(beforeReading.value).length;
    const to = text.length - stripParagraphMark(afterReading.value).length;
    if (from > to) return undefined;
    return { paragraph: index, from, to };
  }
}
