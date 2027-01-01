// @ts-nocheck -- lab setup page outside the plugin workspace.
/* global Office, Word, fetch, console */

import { WordAdapter } from "../../../plugins/word/src/adapters/word/WordAdapter";
import { applyAnalysisSuggestions } from "../../../plugins/word/src/domain/addressing/applyAnalysisSuggestions";
import { WordCustomXmlReviewLedgerAdapter } from "../../../plugins/word/src/adapters/word/ledger/WordCustomXmlReviewLedgerAdapter";
import { WordPendingSuggestionArtifactsAdapter } from "../../../plugins/word/src/adapters/word/ledger/WordPendingSuggestionArtifactsAdapter";
import { ReviewLedgerRepository } from "../../../plugins/word/src/domain/review/ReviewLedgerRepository";
import { STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX } from "../../../plugins/word/src/infrastructure/config";
import { cards, documentText } from "../suggestions";

const KNOWN_LABELS = {
  estilo: "Estilo",
  puntuacion: "Puntuación",
  lexico: "Léxico",
  gramatica: "Gramática",
  tipografia: "Tipografía",
  ortografia: "Ortografía",
};

const lines = [];
const word = new WordAdapter();

function log(line) {
  lines.push(line);
  console.log(`[Setup] ${line}`);
  const out = document.getElementById("log");
  if (out) out.textContent = lines.join("\n");
}

function suggestionOf(card) {
  return {
    id: card.id,
    context: card.context,
    anchor: card.original ?? card.anchor,
    suggestedText: card.proposed,
    justification: card.justification,
    category: KNOWN_LABELS[card.category] ?? card.category,
    severity: card.severity,
    type: card.type,
  };
}

async function upload(action, body) {
  try {
    await fetch(`/lab-log?action=${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body,
    });
  } catch (error) {
    console.error("upload failed", error);
  }
}

function requireEmptyDocument() {
  return Word.run(async (context) => {
    const { body, contentControls } = context.document;
    body.load("text");
    contentControls.load("items");
    const changes = body.getTrackedChanges();
    changes.load("items");
    await context.sync();
    if (body.text.trim() !== "" || contentControls.items.length > 0 || changes.items.length > 0) {
      throw new Error(
        `Refused: document is not empty text=${JSON.stringify(body.text.slice(0, 120))} controls=${contentControls.items.length} changes=${changes.items.length}`
      );
    }
  });
}

async function cleanDocument() {
  const repo = new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter()
  );
  if (!(await repo.clear())) {
    throw new Error("Could not clear the review ledger");
  }
  await Word.run(async (context) => {
    const { body } = context.document;
    context.document.changeTrackingMode = Word.ChangeTrackingMode.off;
    body.getTrackedChanges().rejectAll();
    await context.sync();
    const controls = context.document.contentControls;
    controls.load("items");
    await context.sync();
    for (const control of controls.items) {
      control.delete(false);
    }
    body.clear();
    await context.sync();
  });
  await requireEmptyDocument();
}

async function saveDocument() {
  await Word.run(async (context) => {
    context.document.save();
    await context.sync();
    context.document.load("saved");
    await context.sync();
    if (!context.document.saved) throw new Error("document not saved");
  });
}

async function seed(isReset) {
  const specs = cards.map((card) => ({
    card,
    suggestion: suggestionOf(card),
  }));
  const pendingSpecs = specs.filter((spec) => spec.card.status === "pending");
  if (isReset) await cleanDocument();
  else await requireEmptyDocument();

  await Word.run(async (context) => {
    context.document.changeTrackingMode = Word.ChangeTrackingMode.off;
    const [first, ...rest] = documentText.split("\n");
    context.document.body.insertText(first, "Replace");
    for (const line of rest) {
      context.document.body.insertParagraph(line, "End");
    }
    context.document.body.getRange("Start").select();
    await context.sync();
  });

  const { snapshot, isSelection } = await word.getTextToAnalyze();
  if (isSelection) throw new Error("setup must analyze the whole document");

  const pendingSuggestions = pendingSpecs.map((spec) => spec.suggestion);
  const applied = await applyAnalysisSuggestions(word, snapshot, pendingSuggestions);
  log(
    `applied success=${applied.successCount} failures=${applied.failedSuggestions
      .map((failure) => `${failure.suggestion.id}:${failure.reason}`)
      .join(",")}`
  );
  if (applied.successCount !== pendingSuggestions.length) {
    throw new Error(
      `applied ${applied.successCount}/${pendingSuggestions.length}: ${JSON.stringify(
        applied.failedSuggestions.map((failure) => ({
          id: failure.suggestion.id,
          reason: failure.reason,
          message: failure.message,
        }))
      )}`
    );
  }

  const failures = specs
    .filter((spec) => spec.card.status === "not-applied")
    .map((spec) => ({
      suggestion: spec.suggestion,
      reason: spec.card.failure?.reason ?? "not-found",
      message: spec.card.failure?.message ?? "No se encontró el texto.",
      ...(spec.card.failure?.stage ? { locateFailure: { stage: spec.card.failure.stage } } : {}),
    }));
  const repo = new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter()
  );
  const ledger = await repo.recordAnalysis({
    analysisId: "synthetic-check",
    isSelection: false,
    recordedAt: new Date().toISOString(),
    suggestions: specs.map((spec) => spec.suggestion),
    failures,
  });
  if (!ledger || ledger.entries.length !== cards.length) {
    throw new Error(`ledger entries ${ledger ? ledger.entries.length : "null"}`);
  }

  for (const spec of specs.filter((item) => item.card.status === "accepted")) {
    await repo.recordResolution({
      suggestionId: spec.suggestion.id,
      action: "accept",
      result: { status: "accepted" },
    });
  }
  for (const spec of specs.filter((item) => item.card.status === "rejected")) {
    await repo.recordResolution({
      suggestionId: spec.suggestion.id,
      action: "reject",
      result: { status: "rejected" },
    });
  }

  await saveDocument();

  const inspection = await Word.run(async (context) => {
    const controls = context.document.contentControls;
    controls.load("items/tag");
    await context.sync();
    const tags = controls.items.map((item) => item.tag || "");
    return {
      controls: tags.length,
      wrappers: tags.filter((tag) => tag.startsWith(STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX)).length,
    };
  });
  const restored = await new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter()
  ).restore();
  if (restored.status !== "restored" || restored.ledger.entries.length !== cards.length) {
    throw new Error(
      `restore ${restored.status} entries ${restored.status === "restored" ? restored.ledger.entries.length : "n/a"}`
    );
  }
  const counts = {};
  for (const entry of restored.ledger.entries) {
    const kind =
      entry.review.kind === "resolved"
        ? entry.review.action === "accept"
          ? "accepted"
          : "rejected"
        : entry.review.kind;
    counts[kind] = (counts[kind] || 0) + 1;
  }
  log(
    `seed done specs=${specs.length} pendingApplied=${applied.successCount} controls=${inspection.controls} wrappers=${inspection.wrappers} restore=${restored.status} counts=${JSON.stringify(counts)}`
  );
}

const reset = new URLSearchParams(location.search).has("reset");
Office.onReady((info) => {
  if (info.host !== Office.HostType.Word) return;
  void (async () => {
    try {
      log("ACTION seed start");
      await seed(reset);
      log("ACTION seed PASS");
    } catch (error) {
      log(`ACTION seed FAIL ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    }
    await upload(reset ? "reset" : "seed", `${lines.join("\n")}\n`);
  })();
});
