/* global Word */

/**
 * Word Adapter — implements `IDocumentPort` using Office.js.
 *
 * This facade now delegates text reading, applied-suggestion inspection,
 * navigation, and Track Changes review state concerns to focused modules.
 *
 * @module WordAdapter
 */

import type {
  AddressedSuggestion,
  DocumentSnapshot,
} from "../../domain/addressing/DocumentSnapshot.types";
import type {
  ApplySuggestionsResult,
  PendingSuggestionComment,
  ProgressCallback,
  SuggestionMarkingCallback,
  SelectionSnapshot,
  Suggestion,
  SuggestionNavigationResult,
  SuggestionActionResult,
  DocumentReviewState,
} from "@stylistic/ui";
import type {
  IDocumentPort,
  IResolutionObservabilityPort,
  ISuggestionUpdatePort,
  SuggestionMarkReading,
} from "../../domain/ports";
import type { TextSource } from "../../domain/TextSource.types";
import { NoopResolutionObservabilityAdapter } from "../observability/NoopResolutionObservabilityAdapter";
import { PendingCommentExecutor } from "./apply-comments/PendingCommentExecutor";
import { BatchApplyOrchestrator } from "./BatchApplyOrchestrator";
import { cleanupResolvedComments, getCleanupPreview } from "./cleanup/CommentCleanup";
import { ResolveSuggestionCommand } from "./resolve-suggestion/ResolveSuggestionCommand";
import { WordSelectionMonitorAdapter } from "./WordSelectionMonitorAdapter";
import { WordSuggestionNavigationAdapter } from "./WordSuggestionNavigationAdapter";
import { WordDocumentIdentityAdapter } from "./WordDocumentIdentityAdapter";
import type { TextLocator } from "./WordTextLocatorContext";
import { getDefaultTextLocator } from "./WordTextLocatorContext";
import { WordTextSourceAdapter } from "./WordTextSourceAdapter";
import { WordTrackChangesAdapter } from "./WordTrackChangesAdapter";
import { UpdateSuggestionCommand } from "./UpdateSuggestionCommand";

/** Facade that exposes document-review operations through Office.js. */
export class WordAdapter implements IDocumentPort, ISuggestionUpdatePort {
  private readonly documentIdentityAdapter = new WordDocumentIdentityAdapter();

  private readonly updateSuggestionCommand = new UpdateSuggestionCommand();

  private readonly textSourceAdapter = new WordTextSourceAdapter(this.documentIdentityAdapter);

  private readonly trackChangesAdapter = new WordTrackChangesAdapter();

  private readonly pendingCommentExecutor = new PendingCommentExecutor();

  private readonly selectionMonitor = new WordSelectionMonitorAdapter();

  private readonly suggestionNavigationAdapter: WordSuggestionNavigationAdapter;

  constructor(
    private readonly textLocator: TextLocator = getDefaultTextLocator(),
    private readonly observabilityPort: IResolutionObservabilityPort = new NoopResolutionObservabilityAdapter()
  ) {
    this.suggestionNavigationAdapter = new WordSuggestionNavigationAdapter(this.textLocator);
  }

  /** Resolves the text to analyze from selection or full document. */
  async getTextToAnalyze(): Promise<TextSource> {
    return this.textSourceAdapter.getTextToAnalyze();
  }

  /** Returns the stable persisted UUID associated with the active Word document. */
  async getDocumentUuid(): Promise<string> {
    return this.documentIdentityAdapter.getDocumentUuid();
  }

  /**
   * Applies addressed suggestions as review artifacts, one `Word.run` per
   * paragraph of `snapshot` that has targets.
   */
  async applySuggestions(
    targets: AddressedSuggestion[],
    snapshot: DocumentSnapshot,
    onProgress?: ProgressCallback,
    onMarking?: SuggestionMarkingCallback
  ): Promise<ApplySuggestionsResult> {
    const orchestrator = new BatchApplyOrchestrator({
      ensureTrackChangesActive: () =>
        Word.run((ctx) => this.trackChangesAdapter.ensureTrackChangesActive(ctx)),
      getDocumentReviewState: () => this.trackChangesAdapter.getDocumentReviewState(),
      deriveDocumentState: (state) => this.trackChangesAdapter.deriveDocumentState(state),
    });

    return orchestrator.run(targets, snapshot, onProgress, onMarking);
  }

  /** Inserts the comments an apply batch left pending, in one `Word.run`. */
  async insertPendingComments(comments: readonly PendingSuggestionComment[]): Promise<void> {
    return this.pendingCommentExecutor.insertAll(comments);
  }

  /** Returns the current document-derived Stylistic review state. */
  async getDocumentReviewState(): Promise<DocumentReviewState> {
    return this.trackChangesAdapter.getDocumentReviewState();
  }

  /** Returns a dry-run summary of comments that can be deleted right now. */
  async getCleanupPreview(): Promise<{ deletable: number; kept: number }> {
    return getCleanupPreview();
  }

  /** Deletes Stylistic comments whose tracked changes have been resolved. */
  async cleanupResolvedComments(): Promise<{ deleted: number; kept: number }> {
    return cleanupResolvedComments();
  }

  /** Accepts all Stylistic tracked changes associated with a suggestion. */
  async acceptSuggestion(suggestion: Suggestion): Promise<SuggestionActionResult> {
    return new ResolveSuggestionCommand(suggestion, "accept", this.observabilityPort).execute();
  }

  /** Rejects all Stylistic tracked changes associated with a suggestion. */
  async rejectSuggestion(suggestion: Suggestion): Promise<SuggestionActionResult> {
    return new ResolveSuggestionCommand(suggestion, "reject", this.observabilityPort).execute();
  }

  /** Disables Track Changes only when the user explicitly requests it. */
  async disableTrackChanges(): Promise<void> {
    await this.trackChangesAdapter.disableTrackChanges();
  }

  /** Navigates to the real suggestion artifact when available. */
  async navigateToText(target: Suggestion): Promise<SuggestionNavigationResult> {
    return this.suggestionNavigationAdapter.navigateToText(target);
  }

  /** Reads the document mark of one suggestion for update and resolution checks. */
  readSuggestionMark(target: Suggestion): Promise<SuggestionMarkReading> {
    return this.updateSuggestionCommand.readMark(target);
  }

  /** Rejects the current mark inside its wrapper and applies the new proposal with the same id. */
  updatePendingSuggestion(target: Suggestion, text: string, originalText: string): Promise<void> {
    return this.updateSuggestionCommand.update(target, text, originalText);
  }

  /** Puts the previous proposal back at a proven place when recovery finds no mark. */
  putBackPendingSuggestion(
    target: Suggestion,
    text: string,
    originalText: string
  ): Promise<boolean> {
    return this.updateSuggestionCommand.putBack(target, text, originalText);
  }

  /** Removes a leftover update-operation control after recovery. */
  cleanupSuggestionUpdateOperation(target: Suggestion): Promise<void> {
    return this.updateSuggestionCommand.cleanupOperation(target);
  }

  /** Subscribes to host selection changes for live previews in the UI. */
  subscribeSelectionChanges(listener: (snapshot: SelectionSnapshot) => void): () => void {
    return this.selectionMonitor.subscribe(listener);
  }
}
