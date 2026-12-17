import { UNSERIALIZABLE_ERROR_MESSAGE, WORD_ERROR_MESSAGES } from "@stylistic/design";

/**
 * Maps unknown runtime failures to taskpane-friendly user messages.
 */
export function toTaskpaneUserMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    if (typeof error === "string") {
      return error;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return UNSERIALIZABLE_ERROR_MESSAGE;
    }
  }

  const officeError = error as Error & { code?: string };
  switch (officeError.code) {
    case "AccessDenied":
      return WORD_ERROR_MESSAGES.AccessDenied;
    case "InvalidArgument":
      return WORD_ERROR_MESSAGES.InvalidArgument;
    case "ItemNotFound":
      return WORD_ERROR_MESSAGES.ItemNotFound;
    default:
      return officeError.message;
  }
}
