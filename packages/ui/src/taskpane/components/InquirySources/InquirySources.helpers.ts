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

/** Formats an ISO consultation timestamp as a day, month and year. */
export function consultedDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getUTCFullYear()}`;
}
