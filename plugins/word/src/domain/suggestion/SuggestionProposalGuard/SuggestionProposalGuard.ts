import type { Suggestion, SuggestionResolutionMediatorResult } from "@stylistic/ui";
import type { SuggestionUpdateWorkflow } from "../SuggestionUpdateWorkflow";
import type { ResolutionDelegate } from "./SuggestionProposalGuard.types";

/** Checks that the document mark still shows the card's proposal before accept/reject runs. */
export class SuggestionProposalGuard implements ResolutionDelegate {
  constructor(
    private readonly inner: ResolutionDelegate,
    private readonly workflow: SuggestionUpdateWorkflow
  ) {}

  /** Guards and then delegates one accept. */
  async acceptSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult> {
    await this.workflow.assertResolutionMatches(suggestion);
    return this.inner.acceptSuggestion(suggestion, comment);
  }

  /** Guards and then delegates one reject. */
  async rejectSuggestion(
    suggestion: Suggestion,
    comment?: string
  ): Promise<SuggestionResolutionMediatorResult> {
    await this.workflow.assertResolutionMatches(suggestion);
    return this.inner.rejectSuggestion(suggestion, comment);
  }
}
