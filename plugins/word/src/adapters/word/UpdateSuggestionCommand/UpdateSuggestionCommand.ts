/* global Word */

import { updatedProposalPackage } from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";
import { SuggestionLocator } from "../resolve-suggestion/SuggestionLocator";
import { ApplySuggestionIdentityBuilder } from "../apply-suggestion/ApplySuggestionIdentityBuilder";

/**
 * Real-Word operation that changes a pending suggestion's proposal in one host
 * write, keeping its wrapper, inner control and comment.
 */
export class UpdateSuggestionCommand {
  private readonly identityBuilder = new ApplySuggestionIdentityBuilder();

  /** Replaces the mark content in one host write with the new proposal. */
  async update(target: Suggestion, text: string): Promise<void> {
    await Word.run(async (context) => {
      const locator = new SuggestionLocator(target);
      const located = await locator.locateResolutionArtifacts(context);
      const wrapper = located.selectedCc;
      if (!wrapper) {
        throw new Error("No se encontró la marca pendiente de la sugerencia.");
      }

      const wrapperOoxml = wrapper.getOoxml();
      context.document.load("changeTrackingMode");
      await context.sync();
      const { value } = wrapperOoxml;

      const updated: Suggestion = { ...target, suggestedText: text };
      const packageXml = updatedProposalPackage(value, {
        wrapperTag: this.identityBuilder.buildOperationalWrapperTag(target),
        innerTag: this.identityBuilder.buildSuggestionTag(updated),
        anchor: target.anchor,
        suggestedText: text,
      });

      const previousMode = context.document.changeTrackingMode;
      const mustRestore = previousMode !== Word.ChangeTrackingMode.off;
      if (mustRestore) {
        context.document.changeTrackingMode = Word.ChangeTrackingMode.off;
      }
      wrapper.title = this.identityBuilder.serializeReplaceIdentity(
        this.identityBuilder.buildReplaceIdentity(updated)
      );
      wrapper.insertOoxml(packageXml, Word.InsertLocation.replace);
      if (mustRestore) {
        context.document.changeTrackingMode = previousMode;
      }
      try {
        await context.sync();
      } catch (error) {
        if (mustRestore) {
          try {
            await Word.run(async (restoreContext) => {
              restoreContext.document.changeTrackingMode = previousMode;
              await restoreContext.sync();
            });
          } catch {
            // Keep the original failure when restoring the tracking mode also fails.
          }
        }
        throw error;
      }
    });
  }
}
