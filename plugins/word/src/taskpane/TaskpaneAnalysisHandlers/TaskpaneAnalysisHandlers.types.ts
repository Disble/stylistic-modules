import type {
  ProfileStatus,
  AnalysisProfileId,
  ApplySuggestionsResult,
  Suggestion,
  ResultsPanelDeps,
} from "@stylistic/ui";
import type { DocumentSnapshot } from "../../domain/addressing/DocumentSnapshot.types";
import type {
  IAnalysisPort,
  IDocumentPort,
  IApplyFailureDiagnosticsPort,
} from "../../domain/ports";
import type { ReviewLedgerRepository } from "../../domain/review/ReviewLedgerRepository";
import { PipelineOrchestrator } from "../../domain/pipeline/PipelineOrchestrator";
import { PipelineStateMachine } from "@stylistic/ui";

/** Mutable cancellation flag shared across taskpane analysis handlers. */
type TaskpaneCancelState = {
  value: boolean;
};

/** Collaborators required by the taskpane analysis workflow handlers. */
export type TaskpaneAnalysisHandlersRuntime = {
  analysisPort: IAnalysisPort;
  cardRendererDeps: ResultsPanelDeps;
  cancelState: TaskpaneCancelState;
  documentPort: IDocumentPort;
  getSelectedGenero: () => AnalysisProfileId;
  applyFailureDiagnosticsPort: IApplyFailureDiagnosticsPort;
  orchestrator: PipelineOrchestrator;
  refreshCleanupVisibility: () => Promise<void>;
  reviewLedgerRepository: ReviewLedgerRepository;
  stateMachine: PipelineStateMachine;
};

/** What the taskpane knows about a finished analysis once its suggestions were applied. */
export type PublishedAnalysis = {
  /** Hub analysis id; absent when the pipeline did not report one. */
  analysisId: string | undefined;
  suggestions: Suggestion[];
  applyResult: ApplySuggestionsResult;
  chunkErrors: string[];
  isSelection: boolean;
  /** Status of the style-profile update, when the hub reported it. */
  profile?: ProfileStatus;
};

/** Mutable state the analysis handlers share between runs. */
export type TaskpaneAnalysisHandlersState = {
  /** True while a run or retry waits for queued resolutions to settle. */
  isWaitingForQueuedResolutions: boolean;
  /** Paragraphs read for the analysis that can still be queried again. */
  retryableSnapshot: DocumentSnapshot | undefined;
};
