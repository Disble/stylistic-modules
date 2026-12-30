/* global Word */

import type { Suggestion } from "@stylistic/ui";
import type { SuggestionMarkReading } from "../../../domain/ports";
import { STYLISTIC_TAG_PREFIX } from "../../../infrastructure/config";
import { proposalOutputText, proposalText } from "../../../domain/suggestion/SuggestionProposal";
import { PendingCommentExecutor } from "../apply-comments/PendingCommentExecutor";
import { ApplySuggestionCommand } from "../ApplySuggestionCommand";
import { TrackChangeSubtypeResolver } from "../apply-suggestion/TrackChangeSubtypeResolver";
import { SuggestionLocator } from "../resolve-suggestion/SuggestionLocator";
import { SuggestionResolutionObserver } from "../resolve-suggestion/SuggestionResolutionObserver";
import { ResolveSuggestionOperationalExecutor } from "../resolve-suggestion/ResolveSuggestionOperationalExecutor";
import { ResolutionErrorSerializer } from "../resolve-suggestion/ResolutionErrorParser";
import { ResolutionObservabilityReporter } from "../resolve-suggestion/ResolutionObservabilityAdapter";
import { NoopResolutionObservabilityAdapter } from "../../observability/NoopResolutionObservabilityAdapter";
import type { ApplySuggestionCommandResult } from "../ApplySuggestionCommand";
import { STYLISTIC_UPDATE_OPERATION_TAG_PREFIX } from "./UpdateSuggestionCommand.constants";

/**
 * Real-Word operation for reading and changing a pending suggestion's proposal.
 * It keeps the place with its own operation control, rejects only inside the
 * suggestion wrapper and applies the new proposal again with the same id.
 */
export class UpdateSuggestionCommand {
  private readonly subtypeResolver = new TrackChangeSubtypeResolver();

  /** Reads a comment-only mark from its canonical anchor control. */
  private async readCommentMark(
    context: Word.RequestContext,
    target: Suggestion
  ): Promise<SuggestionMarkReading> {
    const controls = context.document.contentControls.getByTag(
      `${STYLISTIC_TAG_PREFIX}comment-only:${target.id}`
    );
    // eslint-disable-next-line office-addins/no-navigational-load -- Comment-only marks are found by their exact tag.
    controls.load("items,items/text");
    await context.sync();
    const control = controls.items[0];
    if (!control) {
      return { present: false, original: "unknown" };
    }
    const comment = await new SuggestionLocator(target).findColocatedStylisticComment(
      context,
      control
    );
    const originalText = control.text;
    return {
      present: true,
      originalText,
      original: "intact",
      hasComment: comment !== null,
    };
  }

  /** Reads the document mark or, when missing, whether the operation control proves the place. */
  async readMark(target: Suggestion): Promise<SuggestionMarkReading> {
    return Word.run(async (context) => {
      if (target.type === "comment-only") {
        return this.readCommentMark(context, target);
      }
      const locator = new SuggestionLocator(target);
      const located = await locator.locateResolutionArtifacts(context);
      if (located.selectedCc) {
        const wrapper = located.selectedCc;
        const range = wrapper.getRange();
        const original = range.getReviewedText("Original");
        const innerControls = context.document.contentControls.getByTag(
          `${STYLISTIC_TAG_PREFIX}track-change:${target.id}`
        );
        // eslint-disable-next-line office-addins/no-navigational-load -- The mark's proposal is the text inside its inserted-side control.
        innerControls.load("items,items/text");
        const comment = await locator.findColocatedStylisticComment(context, wrapper);
        await context.sync();
        const originalText = this.stripParagraphMark(original.value);
        return {
          present: true,
          proposal: this.proposalFromMark(target, innerControls.items[0]?.text),
          originalText,
          original: "intact",
          hasComment: comment !== null,
        };
      }
      const operation = await this.findOperationControl(context, target);
      if (!operation) {
        return { present: false, original: "unknown" };
      }
      const text = this.stripParagraphMark(operation.text);
      const expected = operation.title || target.anchor;
      return {
        present: false,
        originalText: text,
        original: text === expected ? "intact" : "changed",
      };
    });
  }

  /** Rejects the old mark inside its wrapper and applies the new proposal with the same id. */
  async update(target: Suggestion, text: string, originalText: string): Promise<void> {
    let operationCreated = false;
    let hadComment = false;
    try {
      hadComment = await Word.run(async (context) => {
        const locator = new SuggestionLocator(target);
        const located = await locator.locateResolutionArtifacts(context);
        if (!located.selectedCc) {
          throw new Error("No se encontró la marca pendiente de la sugerencia.");
        }
        const wrapperRange = located.selectedCc.getRange();
        await this.runWithTrackingDisabled(context, async () => {
          const operation = wrapperRange.insertContentControl();
          operationCreated = true;
          operation.tag = this.operationTag(target);
          operation.title = originalText;
          operation.appearance = "Hidden";
          operation.cannotDelete = false;
          await context.sync();
        });

        const freshLocator = new SuggestionLocator(target);
        const freshLocated = await freshLocator.locateResolutionArtifacts(context);
        if (!freshLocated.selectedCc) {
          throw new Error("No se encontró la marca tras conservar el lugar.");
        }
        const observer = new SuggestionResolutionObserver(target, freshLocator);
        const observation = await observer.observeResolutionCandidates(
          context,
          freshLocated.candidates,
          freshLocated.selectedCc
        );
        if (observation.observationStatus !== "confirmed-pending") {
          throw new Error("La marca no expuso los cambios pendientes de la sugerencia.");
        }
        const reporter = new ResolutionObservabilityReporter(
          target.id,
          "reject",
          new NoopResolutionObservabilityAdapter()
        );
        reporter.setWorkflowAttemptId(`${target.id}:update:${Date.now()}`);
        const executor = new ResolveSuggestionOperationalExecutor(
          "reject",
          reporter,
          new ResolutionErrorSerializer()
        );
        const report = await executor.execute(context, observation);
        if (report.error) {
          throw new Error(report.error);
        }
        return observation.selectedComment !== null;
      });

      const applyResult = await Word.run(async (context) =>
        this.applyNewProposal(context, target, text, originalText)
      );
      if (!applyResult.success) {
        throw new Error(applyResult.error ?? "No se pudo aplicar la nueva propuesta.");
      }
      if (hadComment && applyResult.pendingComment) {
        await new PendingCommentExecutor().insertAll([applyResult.pendingComment]);
      }
      await this.verifyWrittenMark(target, text, originalText);
    } catch (error) {
      if (operationCreated) {
        await this.putBackIfMissing(target, originalText).catch(() => undefined);
      }
      throw error;
    } finally {
      if (operationCreated) {
        await this.cleanupOperation(target).catch(() => undefined);
      }
    }
  }

  /** Puts the previous proposal back when the saved document lost its mark but kept the place control. */
  async putBack(target: Suggestion, text: string, originalText: string): Promise<boolean> {
    try {
      const applied = await Word.run(async (context) => {
        const operation = await this.findOperationControl(context, target);
        if (!operation) {
          return false;
        }
        const operationRange = operation.getRange();
        const restoredText = this.stripParagraphMark(operation.text);
        if (restoredText !== originalText) {
          return false;
        }
        const hits = operationRange.search(originalText, { matchCase: true });
        hits.load("items");
        await context.sync();
        if (hits.items.length !== 1) {
          return false;
        }
        const result = await this.applyOnRange(context, hits.items[0], target, text, restoredText);
        return result.success;
      });
      if (applied) {
        await this.cleanupOperation(target);
      }
      return applied;
    } catch {
      return false;
    }
  }

  /** Removes the update operation control with Track Changes temporarily off. */
  async cleanupOperation(target: Suggestion): Promise<void> {
    await Word.run(async (context) => {
      const controls = context.document.contentControls.getByTag(this.operationTag(target));
      // eslint-disable-next-line office-addins/no-navigational-load -- Exact-tag lookup needs the matched controls before deleting them.
      controls.load("items");
      await context.sync();
      const items = controls.items;
      if (items.length === 0) {
        return;
      }
      await this.runWithTrackingDisabled(context, async () => {
        for (const control of items) {
          control.delete(true);
        }
        await context.sync();
      });
    });
  }

  /** Applies the updated suggestion at the place the operation control still holds. */
  private async applyNewProposal(
    context: Word.RequestContext,
    target: Suggestion,
    text: string,
    originalText: string
  ): Promise<ApplySuggestionCommandResult> {
    const operation = await this.findOperationControl(context, target);
    if (!operation) {
      throw new Error("No se encontró el control de la operación de propuesta.");
    }
    const operationRange = operation.getRange();
    const restoredText = this.stripParagraphMark(operation.text);
    if (restoredText !== originalText) {
      throw new Error("El texto original bajo la propuesta cambió.");
    }
    const hits = operationRange.search(originalText, { matchCase: true });
    hits.load("items");
    await context.sync();
    if (hits.items.length !== 1) {
      throw new Error("No se pudo ubicar el texto original bajo la propuesta.");
    }
    return this.applyOnRange(context, hits.items[0], target, text, restoredText);
  }

  /** Runs the apply command with the same suggestion id and new transport text. */
  private applyOnRange(
    context: Word.RequestContext,
    range: Word.Range,
    target: Suggestion,
    text: string,
    targetText: string
  ): Promise<ApplySuggestionCommandResult> {
    const updated: Suggestion = { ...target, suggestedText: text };
    const command = new ApplySuggestionCommand({
      suggestion: updated,
      address: { paragraphKey: "", offset: 0, length: 0 },
      targetText,
    });
    return command.applyAt(context, range);
  }

  /** Reads the mark again after the write and confirms it proposes the new text. */
  private async verifyWrittenMark(
    target: Suggestion,
    text: string,
    originalText: string
  ): Promise<void> {
    const updated: Suggestion = { ...target, suggestedText: text };
    const after = await this.readMark(updated);
    if (
      !after.present ||
      after.originalText !== originalText ||
      after.proposal !== proposalOutputText(updated, text, originalText)
    ) {
      throw new Error("Word no confirmó la nueva propuesta.");
    }
  }

  /** Restores the previous proposal if the failure happened after the mark was rejected. */
  private async putBackIfMissing(target: Suggestion, originalText: string): Promise<void> {
    const mark = await this.readMark(target);
    if (!mark.present && mark.original === "intact") {
      await this.putBack(target, proposalText(target), originalText);
    }
  }

  /** Finds the unique update operation control of one suggestion. */
  private async findOperationControl(
    context: Word.RequestContext,
    target: Suggestion
  ): Promise<Word.ContentControl | null> {
    const controls = context.document.contentControls.getByTag(this.operationTag(target));
    // eslint-disable-next-line office-addins/no-navigational-load -- Exact-tag lookup needs the matched controls before reading the operation range.
    controls.load("items,items/text,items/title");
    await context.sync();
    const items = controls.items;
    return items.length === 1 ? (items[0] as Word.ContentControl) : null;
  }

  /** Builds the operation control tag of one suggestion. */
  private operationTag(target: Suggestion): string {
    return `${STYLISTIC_UPDATE_OPERATION_TAG_PREFIX}${target.id}`;
  }

  /** Reads the visible proposal; a delete-only mark proposes an empty text. */
  private proposalFromMark(
    target: Suggestion,
    currentText: string | undefined
  ): string | undefined {
    const subtype = this.subtypeResolver.resolve(target).subtype;
    if (subtype === "delete-only") {
      return "";
    }
    return currentText;
  }

  /** Removes only the paragraph mark Word appends to reviewed readings. */
  private stripParagraphMark(value: string): string {
    return value.endsWith("\r") ? value.slice(0, -1) : value;
  }

  /** Runs one cleanup with the author's Track Changes setting temporarily off and restored. */
  private async runWithTrackingDisabled(
    context: Word.RequestContext,
    operation: () => Promise<void>
  ): Promise<void> {
    context.document.load("changeTrackingMode");
    await context.sync();
    const previousMode = context.document.changeTrackingMode;
    const mustRestore = previousMode !== Word.ChangeTrackingMode.off;
    if (mustRestore) {
      context.document.changeTrackingMode = Word.ChangeTrackingMode.off;
      await context.sync();
    }
    try {
      await operation();
    } finally {
      if (mustRestore) {
        context.document.changeTrackingMode = previousMode;
        await context.sync();
      }
    }
  }
}
