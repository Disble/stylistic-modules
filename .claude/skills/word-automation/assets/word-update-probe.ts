// @ts-nocheck -- lab asset outside the plugin workspace; TypeScript here has no Office.js project types.
/* global Office, Word, console, fetch, document */

/** Real-Word probe for proposal updates and the beta.3 accept/reject regression. Synthetic documents only. */

import { WordAdapter } from "../../../../plugins/word/src/adapters/word/WordAdapter";
import { applyAnalysisSuggestions } from "../../../../plugins/word/src/domain/addressing/applyAnalysisSuggestions";
import { WordCustomXmlReviewLedgerAdapter } from "../../../../plugins/word/src/adapters/word/ledger/WordCustomXmlReviewLedgerAdapter";
import { WordPendingSuggestionArtifactsAdapter } from "../../../../plugins/word/src/adapters/word/ledger/WordPendingSuggestionArtifactsAdapter";
import { ReviewLedgerRepository } from "../../../../plugins/word/src/domain/review/ReviewLedgerRepository";
import { SuggestionUpdateWorkflow } from "../../../../plugins/word/src/domain/suggestion/SuggestionUpdateWorkflow";
import { SuggestionProposalGuard } from "../../../../plugins/word/src/domain/suggestion/SuggestionProposalGuard";
import {
  STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX,
  STYLISTIC_TAG_PREFIX,
} from "../../../../plugins/word/src/infrastructure/config";

const MARK = "WORDPROBE ";
const P1 = `${MARK}Alpha old phrase and beta second cup stay.`;
const P2 = `${MARK}A plain word and gamma old note end.`;
const P3 = `${MARK}Unrelated alpha line.`;
const word = new WordAdapter();
let lines: string[] = [];

type SuggestionLike = {
  id: string;
  context: string;
  anchor: string;
  suggestedText: string;
  justification: string;
  category: string;
  severity: "low";
  type: "track-change";
};

const S1: SuggestionLike = {
  id: "probe000000000001", context: P1, anchor: "old phrase", suggestedText: "first proposal",
  justification: "Synthetic.", category: "Lab", severity: "low", type: "track-change",
};
const S2: SuggestionLike = {
  id: "probe000000000002", context: P1, anchor: "second cup", suggestedText: "third cup",
  justification: "Synthetic.", category: "Lab", severity: "low", type: "track-change",
};
const S3: SuggestionLike = {
  id: "probe000000000003", context: P2, anchor: "plain word", suggestedText: "**plain word**",
  justification: "Synthetic.", category: "Lab", severity: "low", type: "track-change",
};
const DIFF_A = `${MARK}DiffAccept The  old phrase stays.`;
const DIFF_R = `${MARK}DiffReject The  old phrase stays.`;
const MD_A = `${MARK}MarkdownAccept This belongs here.`;
const MD_R = `${MARK}MarkdownReject This belongs here.`;
const PLAIN_A = `${MARK}PlainAccept old plain phrase stays.`;
const PLAIN_R = `${MARK}PlainReject old plain phrase stays.`;

function log(line: string): void {
  lines.push(line);
  console.log(`[WordUpdateProbe] ${line}`);
  const output = document.getElementById("log");
  if (output) output.textContent = lines.join("\n");
}

Office.onReady((info) => {
  if (info.host !== Office.HostType.Word) return;
  void autorun();
});

async function autorun(): Promise<void> {
  let action = "boot";
  try {
    const response = await fetch(`/lab-autorun?doc=${encodeURIComponent(Office.context.document.url ?? "")}`, { cache: "no-store" });
    if (response.status !== 200) {
      await upload("boot", `no autorun (status ${response.status})\n`);
      return;
    }
    action = ((await response.json()) as { action?: string }).action ?? "unknown";
    log(`ACTION ${action} start`);
    if (action === "prepare") await prepare();
    else if (action === "update-restore") await updateRestore();
    else if (action === "verify") await verify();
    else if (action === "acceptance") await acceptance();
    else throw new Error(`Unknown action ${action}`);
    log(`ACTION ${action} PASS`);
  } catch (error) {
    log(`ACTION ${action} FAIL ${describeError(error)}`);
  }
  await upload(action, `${lines.join("\n")}\n`);
}

async function upload(action: string, body: string): Promise<void> {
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

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Check failed: ${message}`);
  log(`PASS ${message}`);
}

function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function production() {
  const repo = new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter(),
    word
  );
  return { repo, workflow: new SuggestionUpdateWorkflow(word, repo) };
}

async function prepare(): Promise<void> {
  await requireEmptyDocument();
  await Word.run(async (context) => {
    const document = context.document;
    document.changeTrackingMode = Word.ChangeTrackingMode.off;
    [P1, P2, P3].forEach((text) => document.body.insertParagraph(text, "End"));
    await context.sync();
    (await findTextInParagraph(context, P1, "second cup")).font.bold = true;
    await context.sync();
    document.changeTrackingMode = Word.ChangeTrackingMode.trackAll;
    (await findTextInParagraph(context, P3, "alpha")).insertText("beta", Word.InsertLocation.replace);
    await context.sync();
  });
  const { snapshot, isSelection } = await word.getTextToAnalyze();
  check(!isSelection, "whole document is in scope");
  const applied = await applyAnalysisSuggestions(word, snapshot, [S1, S2, S3]);
  check(applied.successCount === 3 && applied.failedSuggestions.length === 0, "seed applied 3 suggestions");
  const s1Comment = applied.pendingComments.filter((comment) => comment.suggestionId === S1.id);
  await word.insertPendingComments(s1Comment);
  const { repo } = production();
  await repo.recordAnalysis({
    analysisId: `probe-${Date.now()}`, isSelection: false, recordedAt: new Date().toISOString(),
    suggestions: [S1, S2, S3], failures: applied.failedSuggestions,
  });
  await saveDocument();
  log(`EVIDENCE prepared ${JSON.stringify(await inspectDocument())}`);
}

async function updateRestore(): Promise<void> {
  const { repo, workflow } = production();
  check((await repo.restore()).status === "restored", "ledger restored");
  const card = (await repo.entry(S1.id))!.suggestion;
  const initial = await word.readSuggestionMark(card);
  check(initial.present && initial.proposal === "first proposal" && initial.originalText === S1.anchor, "initial mark");
  check((await workflow.updateSuggestion(card, "second proposal", "author")).status === "updated", "change s1");
  let after = await repo.entry(S1.id);
  check(after!.initialText === "first proposal" && after!.origin === "author" && !after!.update, "ledger after change");
  check((await word.readSuggestionMark(after!.suggestion)).proposal === "second proposal", "mark shows second");
  check((await countComments()) >= 1, "comment stays");
  check((await workflow.updateSuggestion(after!.suggestion, "third proposal", "author")).status === "updated", "change twice");
  after = await repo.entry(S1.id);
  check(after!.initialText === "first proposal", "initial kept");
  check((await workflow.updateSuggestion(after!.suggestion, "first proposal", "author")).status === "updated", "restore");
  after = await repo.entry(S1.id);
  check(after!.initialText === undefined && after!.origin === undefined && !after!.update, "restore clears fields");
  const neighbor = (await repo.entry(S2.id))!.suggestion;
  check((await workflow.updateSuggestion(neighbor, "fourth cup", "author")).status === "updated", "change s2");
  check((await word.readSuggestionMark(after!.suggestion)).proposal === "first proposal", "s1 unchanged");
  const neighborAfter = (await repo.entry(S2.id))!.suggestion;
  await workflow.updateSuggestion(neighborAfter, "third cup", "author");
  await saveDocument();
}

async function verify(): Promise<void> {
  const evidence = await inspectDocument();
  log(`EVIDENCE persisted ${JSON.stringify(evidence)}`);
  for (const id of [S1.id, S2.id, S3.id]) {
    check(evidence.wrappers.includes(`${STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX}${id}`), `${id} wrapper persisted`);
  }
  check(evidence.inner.includes(`${STYLISTIC_TAG_PREFIX}track-change:${S1.id}`), "s1 inner persisted");
  check(evidence.comments.length >= 1, "comment persisted");
  check(evidence.tracked.some((change: string) => change.includes("Formatted")), "bold revision persisted");
  check(evidence.tracked.some((change: string) => change.includes(":beta:")), "foreign revision persisted");
  const { repo } = production();
  await repo.restore();
  const entry = await repo.entry(S1.id);
  check(entry?.suggestion.suggestedText === "first proposal" && !entry.update, "ledger restored s1");
}

/** Runs both special suggestions through change, restore, accept and reject, plus plain accept and reject. */
async function acceptance(): Promise<void> {
  await requireEmptyDocument();
  await Word.run(async (context) => {
    context.document.changeTrackingMode = Word.ChangeTrackingMode.off;
    [DIFF_A, DIFF_R, MD_A, MD_R, PLAIN_A, PLAIN_R].forEach((text) =>
      context.document.body.insertParagraph(text, "End")
    );
    await context.sync();
  });
  const cases: Array<SuggestionLike & { action: "accept" | "reject"; special: boolean }> = [
    { id: "acc-diff-a", context: DIFF_A, anchor: "The old phrase", suggestedText: "changed diff", action: "accept", special: true, justification: "j", category: "Lab", severity: "low", type: "track-change" },
    { id: "acc-diff-r", context: DIFF_R, anchor: "The old phrase", suggestedText: "changed diff", action: "reject", special: true, justification: "j", category: "Lab", severity: "low", type: "track-change" },
    { id: "acc-md-a", context: MD_A, anchor: "This belongs", suggestedText: "Un *poco* de texto", action: "accept", special: true, justification: "j", category: "Lab", severity: "low", type: "track-change" },
    { id: "acc-md-r", context: MD_R, anchor: "This belongs", suggestedText: "Un *poco* de texto", action: "reject", special: true, justification: "j", category: "Lab", severity: "low", type: "track-change" },
    { id: "acc-plain-a", context: PLAIN_A, anchor: "old plain phrase", suggestedText: "new plain phrase", action: "accept", special: false, justification: "j", category: "Lab", severity: "low", type: "track-change" },
    { id: "acc-plain-r", context: PLAIN_R, anchor: "old plain phrase", suggestedText: "new plain phrase", action: "reject", special: false, justification: "j", category: "Lab", severity: "low", type: "track-change" },
  ];
  const { snapshot } = await word.getTextToAnalyze();
  const applied = await applyAnalysisSuggestions(word, snapshot, cases);
  check(applied.successCount === cases.length, `acceptance seed applied ${applied.successCount}/${cases.length}`);
  const { repo, workflow } = production();
  await repo.recordAnalysis({
    analysisId: `acceptance-${Date.now()}`, isSelection: false, recordedAt: new Date().toISOString(),
    suggestions: cases, failures: [],
  });
  const originalRead = word.readSuggestionMark.bind(word);
  let reads = 0;
  word.readSuggestionMark = async (target: SuggestionLike) => {
    reads += 1;
    return originalRead(target);
  };
  for (const item of cases) {
    let card = (await repo.entry(item.id))!.suggestion;
    const mark = await word.readSuggestionMark(card);
    log(`EVIDENCE ${item.id} originalText=${JSON.stringify(mark.originalText)} proposal=${JSON.stringify(mark.proposal)}`);
    if (item.special) {
      const changed = await workflow.updateSuggestion(card, "otra propuesta", "author");
      check(changed.status === "updated", `${item.id} changed`);
      card = (await repo.entry(item.id))!.suggestion;
      const restored = await workflow.updateSuggestion(card, item.suggestedText, "author");
      check(restored.status === "updated", `${item.id} restored`);
      card = (await repo.entry(item.id))!.suggestion;
      const finalChange = await workflow.updateSuggestion(card, "propuesta final", "author");
      check(finalChange.status === "updated", `${item.id} changed before resolution`);
      card = (await repo.entry(item.id))!.suggestion;
    }
    reads = 0;
    const guard = new SuggestionProposalGuard(
      {
        acceptSuggestion: (target, comment) => word.acceptSuggestion(target),
        rejectSuggestion: (target, comment) => word.rejectSuggestion(target),
      },
      workflow
    );
    const result = item.action === "accept"
      ? await guard.acceptSuggestion(card)
      : await guard.rejectSuggestion(card);
    check(result.status === (item.action === "accept" ? "accepted" : "rejected"), `${item.id} ${item.action}`);
    if (!item.special) check(reads === 0, `${item.id} did not read the mark for accept/reject`);
  }
}

async function requireEmptyDocument(): Promise<void> {
  await Word.run(async (context) => {
    const { body, contentControls } = context.document;
    body.load("text");
    body.paragraphs.load("items");
    contentControls.load("items");
    const changes = body.getTrackedChanges();
    changes.load("items");
    await context.sync();
    if (body.text.trim() !== "" || contentControls.items.length > 0 || changes.items.length > 0) {
      throw new Error("Refused: document is not empty");
    }
  });
}

async function findTextInParagraph(context: Word.RequestContext, paragraphText: string, needle: string): Promise<Word.Range> {
  const paragraphs = context.document.body.paragraphs;
  paragraphs.load("items/text");
  await context.sync();
  const paragraph = paragraphs.items.find((item) => item.text === paragraphText);
  if (!paragraph) throw new Error(`paragraph not found: ${paragraphText}`);
  const hits = paragraph.search(needle, { matchCase: true });
  hits.load("items");
  await context.sync();
  if (hits.items.length !== 1) throw new Error(`"${needle}" found ${hits.items.length} times`);
  return hits.items[0];
}

async function saveDocument(): Promise<void> {
  await Word.run(async (context) => {
    context.document.save();
    await context.sync();
    context.document.load("saved");
    await context.sync();
    if (!context.document.saved) throw new Error("document not saved");
  });
  log("saved");
}

async function countComments(): Promise<number> {
  return Word.run(async (context) => {
    const comments = context.document.body.getComments();
    comments.load("items");
    await context.sync();
    return comments.items.length;
  });
}

async function inspectDocument(): Promise<Record<string, unknown>> {
  return Word.run(async (context) => {
    const { body, contentControls } = context.document;
    body.paragraphs.load("items/text");
    contentControls.load("items/tag,items/title,items/text");
    const comments = body.getComments();
    comments.load("items/content");
    const changes = body.getTrackedChanges();
    changes.load("items/type,items/text,items/author");
    await context.sync();
    const tags = contentControls.items.map((item) => item.tag);
    return {
      paragraphs: body.paragraphs.items.map((item) => item.text),
      wrappers: tags.filter((tag) => tag.startsWith(STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX)),
      inner: tags.filter((tag) => tag.startsWith(STYLISTIC_TAG_PREFIX) && !tag.startsWith(STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX)),
      controls: contentControls.items.map((item) => ({ tag: item.tag, text: item.text })),
      comments: comments.items.map((item) => item.content),
      tracked: changes.items.map((item) => `${item.type}:${item.text}:${item.author}`),
    };
  });
}
