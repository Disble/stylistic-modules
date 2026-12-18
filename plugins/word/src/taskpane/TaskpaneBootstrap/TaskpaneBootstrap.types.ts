import type {
  IDocumentPort,
  IUserCorrectionPreferencesPort,
  IUserPreferencesPort,
} from "../../domain/ports";
import type {
  AnalysisProfileId,
  UserCorrectionPreferences,
  ResultsPanelDeps,
  SettingsDraft,
} from "@stylistic/ui";
import { ReviewLedgerRepository } from "../../domain/review/ReviewLedgerRepository";
import { ReviewSessionMediator } from "../../domain/review/ReviewSessionMediator";

/** Collaborators required by taskpane bootstrap and settings handlers. */
export type TaskpaneBootstrapRuntime = {
  cardRendererDeps: ResultsPanelDeps;
  documentPort: IDocumentPort;
  reviewLedgerRepository: ReviewLedgerRepository;
  reviewSessionMediator: ReviewSessionMediator;
  userCorrectionPreferencesPort: IUserCorrectionPreferencesPort;
  userPreferencesPort: IUserPreferencesPort;
  onSelectionSnapshot: Parameters<IDocumentPort["subscribeSelectionChanges"]>[0];
  setSelectedGenero: (profile: AnalysisProfileId) => void;
  setReportApplyFailures: (enabled: boolean) => void;
  setInsertWordComments: (enabled: boolean) => void;
  supportedAnalysisProfiles: readonly AnalysisProfileId[];
};

/** Settings save handler contract extracted for reuse by the React entrypoint. */
export type SaveTaskpanePreferencesHandler = (
  draft: SettingsDraft
) => Promise<UserCorrectionPreferences>;
