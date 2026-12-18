import { UserCorrectionPreferencesError } from "../../../domain/user-preferences/UserCorrectionPreferencesError";
import {
  SAVE_FAILED_MESSAGE,
  SAVE_INVALID_MESSAGE,
  SAVE_NETWORK_MESSAGE,
  SAVE_UNAUTHENTICATED_MESSAGE,
} from "@stylistic/design";
import type { SettingsDraft } from "./SettingsView.types";

/**
 * Trims the textarea draft and converts a whitespace-only or empty value to
 * the `null` payload the backend expects to "clear" the persisted preferences.
 */
export function normalizeCorrectionInstructions(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Returns the saved value as a string suitable for the textarea draft.
 * `null` collapses to an empty string so the input remains a controlled value.
 */
export function correctionInstructionsToDraft(value: string | null): string {
  return value ?? "";
}

/**
 * Whether the form holds a change to save: any value of the draft (with its
 * correction instructions already normalized) differs from the saved one.
 */
export function isSettingsDraftDirty(draft: SettingsDraft, saved: SettingsDraft): boolean {
  return (
    draft.correctionInstructions !== saved.correctionInstructions ||
    draft.analysisProfile !== saved.analysisProfile ||
    draft.reportApplyFailures !== saved.reportApplyFailures ||
    draft.insertWordComments !== saved.insertWordComments
  );
}

/** Maps a domain failure into the user-facing message rendered in the form. */
export function describeSaveError(error: unknown): string {
  if (error instanceof UserCorrectionPreferencesError) {
    switch (error.reason) {
      case "unauthenticated":
        return SAVE_UNAUTHENTICATED_MESSAGE;
      case "invalid-request":
        return SAVE_INVALID_MESSAGE;
      case "network":
        return SAVE_NETWORK_MESSAGE;
      default:
        return SAVE_FAILED_MESSAGE;
    }
  }
  return SAVE_FAILED_MESSAGE;
}
