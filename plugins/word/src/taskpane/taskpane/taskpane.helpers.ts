/* global Office, __ADDIN_VERSION__ */

import { createHub } from "@stylistic/hub-client";
import type { Hub } from "@stylistic/hub-client";
import type { InquiryCard, ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import { ConsoleResolutionObservabilityAdapter } from "../../adapters/observability/ConsoleResolutionObservabilityAdapter";
import { HubAnalysisAdapter } from "../../adapters/hub/HubAnalysisAdapter";
import { HubApplyFailureDiagnosticsAdapter } from "../../adapters/hub/HubApplyFailureDiagnosticsAdapter";
import { HubFeedbackAdapter } from "../../adapters/hub/HubFeedbackAdapter";
import { HubUserCorrectionPreferencesAdapter } from "../../adapters/hub/HubUserCorrectionPreferencesAdapter";
import { OfficeUserPreferencesAdapter } from "../../adapters/preferences/OfficeUserPreferencesAdapter";
import { WordCustomXmlReviewLedgerAdapter } from "../../adapters/word/ledger/WordCustomXmlReviewLedgerAdapter";
import { WordPendingSuggestionArtifactsAdapter } from "../../adapters/word/ledger/WordPendingSuggestionArtifactsAdapter";
import { WordAdapter } from "../../adapters/word/WordAdapter";
import { WordInquirySourceAdapter } from "../../adapters/word/WordInquirySourceAdapter";
import { PreferenceGatedApplyFailureDiagnostics } from "../../domain/diagnostics/PreferenceGatedApplyFailureDiagnostics";
import { AnalyzeChunksHandler } from "../../domain/pipeline/handlers/AnalyzeChunksHandler";
import { ApplySuggestionsHandler } from "../../domain/pipeline/handlers/ApplySuggestionsHandler";
import { CheckConnectionHandler } from "../../domain/pipeline/handlers/CheckConnectionHandler";
import { ChunkTextHandler } from "../../domain/pipeline/handlers/ChunkTextHandler";
import { ReadTextHandler } from "../../domain/pipeline/handlers/ReadTextHandler";
import { PipelineOrchestrator } from "../../domain/pipeline/PipelineOrchestrator";
import {
  PipelineStateMachine,
  setSelectionPreviewSnapshot,
  getTaskpaneShellState,
  setTaskpaneInsertWordComments,
  setTaskpaneReportApplyFailures,
  setTaskpaneSelectedGenero,
} from "@stylistic/ui";
import type {
  IFeedbackPort,
  IApplyFailureDiagnosticsPort,
  IUserCorrectionPreferencesPort,
  IUserPreferencesPort,
} from "../../domain/ports";
import { ReviewLedgerRecordingResolver } from "../../domain/review/ReviewLedgerRecordingResolver";
import { ReviewLedgerRepository } from "../../domain/review/ReviewLedgerRepository";
import { ReviewSessionMediator } from "../../domain/review/ReviewSessionMediator";
import { SuggestionProposalGuard } from "../../domain/suggestion/SuggestionProposalGuard";
import { SuggestionUpdateWorkflow } from "../../domain/suggestion/SuggestionUpdateWorkflow";
import { proposalOfEntry } from "../../domain/suggestion/SuggestionProposal";
import { DEFAULT_PROFILES, POLL_INTERVAL_MS } from "../../infrastructure/config";
import { createFetchRequest } from "../../infrastructure/hub/HubFetchTransport";
import { buildHubApiBaseUrl, readHubToken } from "../../infrastructure/hub/HubConnection.helpers";
import type { ResultsPanelDeps } from "@stylistic/ui";
import type { TaskpaneAnalysisHandlersRuntime } from "../TaskpaneAnalysisHandlers";
import { enqueueWordTask } from "../ResolutionQueueStore";
import { refreshCleanupVisibility } from "../TaskpaneBootstrap";
import type { TaskpaneBootstrapRuntime } from "../TaskpaneBootstrap";
import type { TaskpaneComposition } from "./taskpane.types";

/**
 * Builds the composition root of the taskpane: every adapter, mediator and the
 * pipeline, wired once and shared by the handlers that the React shell triggers.
 * @returns The hub token, review repository, state machine and the two handler runtimes.
 */
export function createTaskpaneComposition(): TaskpaneComposition {
  const observabilityPort = new ConsoleResolutionObservabilityAdapter();
  const documentPort = new WordAdapter(undefined, observabilityPort);
  const inquiryReader = new WordInquirySourceAdapter();
  const userPreferencesPort: IUserPreferencesPort = new OfficeUserPreferencesAdapter();
  const hubToken = readHubToken(globalThis.document);
  // A pane the hub did not serve has no token: `handleAnalyze` refuses to start before any request is
  // sent, and the requests the pane makes on its own (preferences) go out with no Authorization header
  // and come back 401.
  const hub = createHub({
    baseUrl: buildHubApiBaseUrl(globalThis.location?.origin ?? ""),
    token: hubToken ?? "",
    request: createFetchRequest(),
  });
  const userCorrectionPreferencesPort: IUserCorrectionPreferencesPort =
    new HubUserCorrectionPreferencesAdapter(hub);
  const analysisPort = new HubAnalysisAdapter(hub);

  const feedbackPort: IFeedbackPort = new HubFeedbackAdapter(hub);
  const applyFailureDiagnosticsPort: IApplyFailureDiagnosticsPort =
    new PreferenceGatedApplyFailureDiagnostics(
      new HubApplyFailureDiagnosticsAdapter(hub, {
        // Injected by webpack's DefinePlugin; absent when the module runs under Vitest.
        addinVersion: typeof __ADDIN_VERSION__ === "string" ? __ADDIN_VERSION__ : "unknown",
        readHost: () => ({
          platform: String(Office.context.diagnostics.platform),
          version: Office.context.diagnostics.version,
        }),
      }),
      userPreferencesPort
    );
  const reviewLedgerRepository = new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter(),
    documentPort
  );
  const feedbackWithConsulted: IFeedbackPort = {
    sendFeedback: async (payload) => {
      const entry = await reviewLedgerRepository.entry(payload.suggestionId);
      await feedbackPort.sendFeedback(
        entry?.consulted === true ? { ...payload, consulted: true } : payload
      );
    },
  };
  const reviewSessionMediator = new ReviewSessionMediator(
    documentPort,
    feedbackWithConsulted,
    async (suggestionId) => proposalOfEntry(await reviewLedgerRepository.entry(suggestionId))
  );
  const recordingResolver = new ReviewLedgerRecordingResolver(
    reviewSessionMediator,
    reviewLedgerRepository
  );
  const updateWorkflow = new SuggestionUpdateWorkflow(documentPort, reviewLedgerRepository);
  const resolutionGuard = new SuggestionProposalGuard(recordingResolver, updateWorkflow);
  const runningUpdates = new Map<
    string,
    { text: string; origin: ProposalOrigin; promise: Promise<UpdateOutcome> }
  >();
  const updateSuggestion = (
    target: Parameters<NonNullable<ResultsPanelDeps["updateSuggestion"]>>[0],
    text: string,
    origin: ProposalOrigin
  ): Promise<UpdateOutcome> => {
    const running = runningUpdates.get(target.id);
    if (running) {
      return running.text === text && running.origin === origin
        ? running.promise
        : Promise.resolve({ status: "failed" });
    }
    let outcome: UpdateOutcome = { status: "failed" };
    const promise = enqueueWordTask(async () => {
      try {
        outcome = await updateWorkflow.updateSuggestion(target, text, origin);
      } catch {
        outcome = { status: "failed" };
      }
    }).then(() => outcome);
    runningUpdates.set(target.id, { text, origin, promise });
    void promise.finally(() => {
      runningUpdates.delete(target.id);
    });
    return promise;
  };

  const orchestrator = new PipelineOrchestrator([
    new ReadTextHandler(),
    new CheckConnectionHandler(),
    new ChunkTextHandler(),
    new AnalyzeChunksHandler(POLL_INTERVAL_MS),
    new ApplySuggestionsHandler(applyFailureDiagnosticsPort),
  ]);

  const stateMachine = new PipelineStateMachine();
  const cancelState = { value: false };

  const inquiries = {
    canInquire: () => hub.canInquire(),
    inquiryAvailability: () =>
      hub.inquiryAvailability
        ? hub.inquiryAvailability()
        : hub
            .canInquire()
            .then((available) => ({ available: available === true, progress: false })),
    inquiryProgress: (progressId: string) =>
      hub.inquiryProgress ? hub.inquiryProgress(progressId) : Promise.resolve({ steps: [] }),
    inquiryStop: (progressId: string) =>
      hub.inquiryStop ? hub.inquiryStop(progressId) : Promise.resolve(),
    noteConsulted: (cardId: string) => {
      void reviewLedgerRepository.recordConsulted(cardId);
    },
    inquire: (request: Parameters<Hub["inquire"]>[0]) => hub.inquire(request),
    readInquiry: (_cardId: string, card: InquiryCard) => inquiryReader.read(card),
    openExternal: (url: string) => {
      const ui = typeof Office !== "undefined" && Office.context ? Office.context.ui : undefined;
      if (ui && typeof ui.openBrowserWindow === "function") {
        ui.openBrowserWindow(url);
        return;
      }
      window.open(url, "_blank", "noopener");
    },
  };

  // Deps injected into the card renderer: closures over the ports above.
  const cardRendererDeps: ResultsPanelDeps = {
    navigateToText: (target) => documentPort.navigateToText(target),
    acceptSuggestion: (s, comment) => resolutionGuard.acceptSuggestion(s, comment),
    rejectSuggestion: (s, comment) => resolutionGuard.rejectSuggestion(s, comment),
    discardSuggestions: (ids) => reviewLedgerRepository.discard(ids),
    reinstateSuggestions: (discarded) => reviewLedgerRepository.reinstate(discarded),
    inquiries,
    updateSuggestion,
  };

  const bootstrapRuntime: TaskpaneBootstrapRuntime = {
    cardRendererDeps,
    documentPort,
    onSelectionSnapshot: setSelectionPreviewSnapshot,
    reviewLedgerRepository,
    reviewSessionMediator,
    setSelectedGenero: setTaskpaneSelectedGenero,
    setReportApplyFailures: setTaskpaneReportApplyFailures,
    setInsertWordComments: setTaskpaneInsertWordComments,
    supportedAnalysisProfiles: DEFAULT_PROFILES.map((profile) => profile.id),
    userCorrectionPreferencesPort,
    userPreferencesPort,
  };

  const analysisHandlersRuntime: TaskpaneAnalysisHandlersRuntime = {
    analysisPort,
    cardRendererDeps,
    cancelState,
    documentPort,
    getSelectedGenero: () => getTaskpaneShellState().selectedGenero,
    applyFailureDiagnosticsPort,
    orchestrator,
    refreshCleanupVisibility: () => refreshCleanupVisibility(bootstrapRuntime),
    reviewLedgerRepository,
    stateMachine,
  };

  return {
    analysisHandlersRuntime,
    bootstrapRuntime,
    hubToken,
    reviewLedgerRepository,
    stateMachine,
  };
}

/**
 * Logs and reports whether an analysis is running.
 * @param stateMachine Pipeline state machine that knows whether a run is in flight.
 * @returns True when an analysis is running and the review memory must not be cleared.
 */
export function isAnalysisRunning(stateMachine: PipelineStateMachine): boolean {
  if (stateMachine.isRunning) {
    console.warn("[Taskpane] Review memory not cleared: an analysis is running.");
    return true;
  }
  return false;
}
