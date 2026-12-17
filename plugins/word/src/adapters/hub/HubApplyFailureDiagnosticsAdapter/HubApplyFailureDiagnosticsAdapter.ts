/**
 * Hub Apply Failure Diagnostics Adapter — implements
 * `IApplyFailureDiagnosticsPort` against Stylistic Hub API v1.
 *
 * Posts each suggestion the add-in could not apply to
 * `POST /diagnostics/apply-failures`. The hub answers `202` whether its log
 * is switched on or off, and joins the suggestion it already stored.
 * Fire-and-forget: every failure, including a `404` from a hub without the
 * route, is swallowed by the hub client.
 *
 * @module HubApplyFailureDiagnosticsAdapter
 */

import type { Hub } from "@stylistic/hub-client";
import type { ApplyFailureReport } from "../../../domain/DocumentApplication.types";
import type { IApplyFailureDiagnosticsPort } from "../../../domain/ports";
import {
  APPLY_FAILURE_APPLIED_BEFORE_MAX_COUNT,
  APPLY_FAILURE_LABEL_MAX_LENGTH,
  APPLY_FAILURE_MESSAGE_MAX_LENGTH,
  APPLY_FAILURE_UNKNOWN_LABEL,
} from "./HubApplyFailureDiagnosticsAdapter.constants";
import type {
  ApplyFailureHostInfo,
  ApplyFailureRequestBody,
  ApplyFailureRuntimeInfo,
} from "./HubApplyFailureDiagnosticsAdapter.types";

/** Sends non-blocking apply-failure reports to the hub's diagnostics log. */
export class HubApplyFailureDiagnosticsAdapter implements IApplyFailureDiagnosticsPort {
  constructor(
    private readonly hub: Hub,
    private readonly runtimeInfo: ApplyFailureRuntimeInfo
  ) {}

  /** Reports one not-found suggestion. Never throws. */
  async reportApplyFailure(report: ApplyFailureReport): Promise<void> {
    await this.hub.reportApplyFailure(this.buildBody(report));
  }

  /** Maps a domain report to the hub body, within the contract's limits. */
  private buildBody(report: ApplyFailureReport): ApplyFailureRequestBody {
    const host = this.readHostSafely();

    return {
      suggestionId: report.suggestionId,
      documentId: report.documentId,
      reason: report.reason,
      stage: report.stage,
      message: this.label(report.message, APPLY_FAILURE_MESSAGE_MAX_LENGTH),
      ...(report.appliedBefore === undefined || report.appliedBefore.length === 0
        ? {}
        : { appliedBefore: report.appliedBefore.slice(-APPLY_FAILURE_APPLIED_BEFORE_MAX_COUNT) }),
      addinVersion: this.label(this.runtimeInfo.addinVersion, APPLY_FAILURE_LABEL_MAX_LENGTH),
      host: {
        platform: this.label(host.platform, APPLY_FAILURE_LABEL_MAX_LENGTH),
        version: this.label(host.version, APPLY_FAILURE_LABEL_MAX_LENGTH),
      },
    };
  }

  /** Reads the Word host, falling back to unknown labels when Office is not ready. */
  private readHostSafely(): ApplyFailureHostInfo {
    try {
      return this.runtimeInfo.readHost();
    } catch {
      return { platform: APPLY_FAILURE_UNKNOWN_LABEL, version: APPLY_FAILURE_UNKNOWN_LABEL };
    }
  }

  /** Truncates a required string, replacing a blank one with the unknown label. */
  private label(value: string, maxLength: number): string {
    const trimmed = value.trim();
    return trimmed === "" ? APPLY_FAILURE_UNKNOWN_LABEL : trimmed.slice(0, maxLength);
  }
}
