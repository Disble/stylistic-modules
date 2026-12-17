import { markdownFormatting } from "@stylistic/core";
import type { Suggestion } from "../../../../domain/suggestion/Suggestion.types";
import type {
  TrackChangeFormattingInstruction,
  TrackChangeSubtypeResolution,
} from "./TrackChangeSubtypeResolver.types";

/**
 * Resolves the native Word Track Changes subtype represented by a suggestion.
 *
 * The backend currently encodes typography as markdown in `suggestedText`; this
 * resolver turns that transport encoding into an explicit adapter subtype so the
 * apply command never inserts literal `*...*` / `**...**` text into Word.
 */
export class TrackChangeSubtypeResolver {
  /** Classifies a suggestion without touching Word host state. */
  resolve(suggestion: Suggestion): TrackChangeSubtypeResolution {
    const hasAnchor = suggestion.anchor.length > 0;
    const suggestedText = suggestion.suggestedText ?? "";

    if (!hasAnchor && suggestedText.length > 0) {
      return { subtype: "insert" };
    }

    if (hasAnchor && suggestedText.length === 0) {
      return { subtype: "delete-only" };
    }

    const formatting = this.parseFormattingInstruction(suggestion);
    if (formatting) {
      return { subtype: "formatting", formatting };
    }

    return { subtype: "replace" };
  }

  /** Extracts a supported markdown formatting instruction for the exact anchor (the rule is shared with the legacy add-in). */
  parseFormattingInstruction(suggestion: Suggestion): TrackChangeFormattingInstruction | null {
    const kind = markdownFormatting(suggestion.suggestedText ?? "", suggestion.anchor);
    return kind ? { kind, text: suggestion.anchor } : null;
  }
}
