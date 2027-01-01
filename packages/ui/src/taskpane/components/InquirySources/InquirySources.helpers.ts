import type { InquirySource } from "@stylistic/core";
import { INQUIRY_SOURCES_COPY } from "./InquirySources.constants";

/** Ref callback that moves focus to the source a citation opened. */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}

/** Label of the sources toggle of a turn. */
export function sourcesLabel(count: number): string {
  return `${INQUIRY_SOURCES_COPY.title} (${count})`;
}

/** Name of a source kind for the author. */
export function sourceKind(kind: InquirySource["kind"]): string {
  return kind === "web" ? INQUIRY_SOURCES_COPY.web : INQUIRY_SOURCES_COPY.specialist;
}
