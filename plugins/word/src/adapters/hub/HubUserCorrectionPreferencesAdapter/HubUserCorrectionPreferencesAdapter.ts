/* global console */

import type { Hub } from "@stylistic/hub-client";
import type { IUserCorrectionPreferencesPort } from "../../../domain/ports";
import type { UserCorrectionPreferences } from "../../../domain/user-preferences/UserCorrectionPreferences.types";
import { UserCorrectionPreferencesError } from "../../../domain/user-preferences/UserCorrectionPreferencesError";
import { readHubErrorDetail, readHubErrorStatus } from "../HubErrorParser.helpers";

/**
 * Hub-backed implementation of {@link IUserCorrectionPreferencesPort}
 * (`GET`/`PUT /preferences` on Stylistic Hub API v1).
 *
 * Owns the translation between transport-level signals (the status a hub
 * refusal carries, fetch rejections) and domain-meaningful failure reasons.
 * The presentation layer never sees raw hub errors — only typed
 * {@link UserCorrectionPreferencesError} values.
 */
export class HubUserCorrectionPreferencesAdapter implements IUserCorrectionPreferencesPort {
  constructor(private readonly hub: Hub) {}

  async load(): Promise<UserCorrectionPreferences> {
    try {
      return await this.hub.preferences();
    } catch (error) {
      throw this.toDomainError(error);
    }
  }

  async save(correctionInstructions: string | null): Promise<UserCorrectionPreferences> {
    try {
      return await this.hub.savePreferences(correctionInstructions);
    } catch (error) {
      throw this.toDomainError(error);
    }
  }

  private toDomainError(error: unknown): UserCorrectionPreferencesError {
    const status = readHubErrorStatus(error);
    if (status !== undefined) {
      console.error(`🔴 [UserCorrectionPreferencesAdapter] HTTP ${status}:`, error);
      const detail = readHubErrorDetail(error);
      if (status === 401) {
        return new UserCorrectionPreferencesError("unauthenticated", detail);
      }
      if (status === 400) {
        return new UserCorrectionPreferencesError("invalid-request", detail);
      }
      return new UserCorrectionPreferencesError("unknown", detail);
    }
    if (error instanceof TypeError) {
      console.error("🔴 [UserCorrectionPreferencesAdapter] Network error:", error);
      return new UserCorrectionPreferencesError("network", error.message);
    }
    if (error instanceof Error) {
      console.error("🔴 [UserCorrectionPreferencesAdapter] Unexpected error:", error);
      return new UserCorrectionPreferencesError("unknown", error.message);
    }
    console.error("🔴 [UserCorrectionPreferencesAdapter] Non-Error thrown:", error);
    return new UserCorrectionPreferencesError("unknown");
  }
}
