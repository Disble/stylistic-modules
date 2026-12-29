/** Ref callback that puts the author in a field as soon as it appears. */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}

/** Ref callback that brings a new part of the conversation into view, from its start when it does not fit. */
export function revealOnMount(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "nearest" });
}
