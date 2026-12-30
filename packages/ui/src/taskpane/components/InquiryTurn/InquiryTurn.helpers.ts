/** Ref callback that brings a new question into view with 8px above its bubble. */
export function revealQuestion(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "start" });
}
