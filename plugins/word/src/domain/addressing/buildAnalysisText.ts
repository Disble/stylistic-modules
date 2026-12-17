import { buildAnalysisText as buildSharedAnalysisText } from "@stylistic/core";
import type { AnalysisText, DocumentSnapshot } from "./DocumentSnapshot.types";

/**
 * Derives the text sent to analysis from the snapshot (the rule is shared with
 * the legacy add-in) and reports where each paragraph's own text sits in it,
 * under the paragraph's host key.
 */
export function buildAnalysisText(snapshot: DocumentSnapshot): AnalysisText {
  const { text, paragraphs } = buildSharedAnalysisText(snapshot.paragraphs);
  return {
    text,
    paragraphs: paragraphs.map((span, index) => ({ key: snapshot.paragraphs[index].key, ...span })),
  };
}
