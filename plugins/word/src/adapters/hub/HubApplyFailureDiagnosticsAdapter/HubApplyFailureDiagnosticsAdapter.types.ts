/** Word host details sent with each report (`Office.context.diagnostics`). */
export type ApplyFailureHostInfo = {
  platform: string;
  version: string;
};

/** Runtime facts about the add-in, injected by the composition root. */
export type ApplyFailureRuntimeInfo = {
  addinVersion: string;
  /** Read lazily on each report; may throw before Office is ready. */
  readHost: () => ApplyFailureHostInfo;
};

/** `POST /diagnostics/apply-failures` request body, as the server's contract states it. */
export type { HubApplyFailureBody as ApplyFailureRequestBody } from "@stylistic/hub-contract";
