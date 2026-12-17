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

import { APPLY_FAILURE_UNKNOWN_LABEL, buildApplyFailureBody } from "@stylistic/core";
import type { Hub } from "@stylistic/hub-client";
import type { ApplyFailureReport } from "../../../domain/DocumentApplication.types";
import type { IApplyFailureDiagnosticsPort } from "../../../domain/ports";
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

    return buildApplyFailureBody(report, {
      addinVersion: this.runtimeInfo.addinVersion,
      platform: host.platform,
      version: host.version,
    });
  }

  /** Reads the Word host, falling back to unknown labels when Office is not ready. */
  private readHostSafely(): ApplyFailureHostInfo {
    try {
      return this.runtimeInfo.readHost();
    } catch {
      return { platform: APPLY_FAILURE_UNKNOWN_LABEL, version: APPLY_FAILURE_UNKNOWN_LABEL };
    }
  }
}
