import { UNKNOWN_ERROR_TEXT } from "@stylistic/design";

/**
 * Reads the user-facing explanation of a failed hub request.
 *
 * The hub client already turns a refusal into an error whose message is the problem's `detail`
 * (or `title`), and a transport failure keeps its own message.
 */
export function readHubErrorDetail(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return UNKNOWN_ERROR_TEXT;
}

/** Returns the HTTP status of a failed hub request, or undefined when it never got one. */
export function readHubErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return undefined;
  }

  const { status } = error as { status?: unknown };
  return typeof status === "number" && Number.isInteger(status) ? status : undefined;
}
