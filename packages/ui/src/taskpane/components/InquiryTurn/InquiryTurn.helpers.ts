/** Ref callback that brings a new part of the conversation into view, from its start when it does not fit. */
export function revealOnMount(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "nearest" });
}
