import { WORD_ERROR_CODES } from "./SuggestionUpdateWorkflow.constants";

/** Returns an allowlisted structural reason for a controlled UnsupportedContent failure. */
function structuralReason(message: string): string {
  const fixed = [
    "The operational wrapper was not found in its document XML",
    "The operational wrapper has no w:sdtContent",
    "The inner control has no w:sdtContent",
    "The operational wrapper is empty",
    "The wrapper package has no comments part for its comment markers",
    "The revised mark has no paragraph",
    "The replacement has no inserted side",
    "Unsupported nested w:sdt in the content",
    "The range has no w:r runs",
    "Unsupported original text in the operational wrapper",
    "Malformed XML",
  ];
  if (fixed.indexOf(message) >= 0) return message;
  const controlled = [
    /^(Unsupported (?:element in (?:paragraph|range|run|the operational wrapper content)|custom XML range marker inside edited content|tracked revision outside the tagged replacement|tracked revision inside deleted text|paragraph property in the operational wrapper): )((?:[A-Za-z_][A-Za-z0-9_.-]*:)?[A-Za-z_][A-Za-z0-9_.-]*)$/,
    /^(Expected exactly one w:p in the (?:content|range|operational wrapper content), found )([0-9]{1,4})$/,
  ];
  if (controlled.some((pattern) => pattern.test(message))) return message;
  return "unsupported-content";
}

/** Structured, safe failure details for proposal update logs. */
export function safeUpdateFailure(
  error: unknown,
  suggestionId: string
): { suggestionId: string; code: string; reason: string } {
  const record = Object(error) as { name?: unknown; code?: unknown; message?: unknown };
  if (record.name === "UnsupportedContent") {
    return {
      suggestionId: suggestionId,
      code: "UnsupportedContent",
      reason: structuralReason(String(record.message)),
    };
  }
  const hostCode = String(record.code);
  return {
    suggestionId: suggestionId,
    code: WORD_ERROR_CODES.indexOf(hostCode) >= 0 ? hostCode : "HostError",
    reason: "host-error",
  };
}
