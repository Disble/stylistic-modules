// @ts-nocheck -- lab asset outside the plugin workspace; TypeScript here has no Office.js project types.
/* global Office, Word, console, fetch, document */

/** Real-Word probe for proposal updates and the beta.3 accept/reject regression. Synthetic documents only. */

import { WordAdapter } from "../../../../plugins/word/src/adapters/word/WordAdapter";
import { applyAnalysisSuggestions } from "../../../../plugins/word/src/domain/addressing/applyAnalysisSuggestions";
import { WordCustomXmlReviewLedgerAdapter } from "../../../../plugins/word/src/adapters/word/ledger/WordCustomXmlReviewLedgerAdapter";
import { WordPendingSuggestionArtifactsAdapter } from "../../../../plugins/word/src/adapters/word/ledger/WordPendingSuggestionArtifactsAdapter";
import { ReviewLedgerRepository } from "../../../../plugins/word/src/domain/review/ReviewLedgerRepository";
import { SuggestionUpdateWorkflow } from "../../../../plugins/word/src/domain/suggestion/SuggestionUpdateWorkflow";
import { buildPackage } from "../../../../packages/core/src/wordOoxml/package/package";
import {
  STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX,
  STYLISTIC_TAG_PREFIX,
} from "../../../../plugins/word/src/infrastructure/config";

const MARK = "WORDPROBE ";
const TRACK_ON = "TrackAll";
const TRACK_OFF = "Off";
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

function updateErrorFields(error: unknown): Record<string, unknown> {
  const value = (error ?? {}) as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    debugInfo?: { errorLocation?: unknown };
  };
  return {
    name: value.name ?? null,
    message: value.message ?? (error instanceof Error ? error.message : String(error)),
    code: value.code ?? null,
    errorLocation: value.debugInfo?.errorLocation ?? null,
  };
}

function production() {
  const repo = new ReviewLedgerRepository(
    new WordCustomXmlReviewLedgerAdapter(),
    new WordPendingSuggestionArtifactsAdapter()
  );
  const updatePort = {
    async updatePendingSuggestion(target: SuggestionLike, text: string): Promise<void> {
      try {
        await word.updatePendingSuggestion(target, text);
      } catch (error) {
        log(`EVIDENCE updatePendingSuggestion rejected ${JSON.stringify(updateErrorFields(error))}`);
        throw error;
      }
    },
  };
  return { repo, workflow: new SuggestionUpdateWorkflow(updatePort, repo) };
}

async function logNotUpdated(
  repo: ReviewLedgerRepository,
  target: SuggestionLike,
  text: string,
  status: string
): Promise<void> {
  try {
    const proposal = await proposalText(target.id);
    const entry = await repo.entry(target.id);
    const document = await inspectDocument();
    log(
      `EVIDENCE update-not-updated ${JSON.stringify({
        id: target.id,
        requested: text,
        status,
        proposal,
        entry,
        document,
      })}`
    );
  } catch (error) {
    log(`EVIDENCE update-not-updated-log-failed ${describeError(error)}`);
  }
}

async function updateProposal(
  workflow: SuggestionUpdateWorkflow,
  repo: ReviewLedgerRepository,
  target: SuggestionLike,
  text: string,
  origin: "author" | "alternative"
) {
  try {
    const outcome = await workflow.updateSuggestion(target, text, origin);
    if (outcome.status !== "updated") {
      await logNotUpdated(repo, target, text, outcome.status);
    }
    return outcome;
  } catch (error) {
    await logNotUpdated(repo, target, text, "threw");
    throw error;
  }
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
    document.body.insertOoxml(
      buildPackage(
        '<w:ins w:id="901" w:author="Otra Autora" w:date="2026-12-30T00:00:00Z"><w:r><w:t xml:space="preserve">WORDPROBE Otra autora afuera.</w:t></w:r></w:ins>'
      ),
      Word.InsertLocation.end
    );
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
  const initial = await inspectDocument();
  const commentsBefore = initial.comments as string[];
  const foreignBefore = (initial.tracked as string[]).filter((change) => change.endsWith(":Otra Autora"));
  check(commentsBefore.length === 1 && commentsBefore[0]!.includes("[Lab]"), "commented suggestion has its comment and the others do not");
  check(foreignBefore.length >= 1, "another author's change exists outside the marks");
  check((await trackingMode()) === TRACK_ON, "tracking starts on");
  let card = (await repo.entry(S1.id))!.suggestion;
  check((await proposalText(S1.id)) === "first proposal", "initial mark");
  check((await updateProposal(workflow, repo, card, "second proposal", "author")).status === "updated", "change s1");
  let after = await repo.entry(S1.id);
  check(after!.initialText === "first proposal" && after!.origin === "author" && !after!.update, "ledger after change");
  check((await proposalText(S1.id)) === "second proposal", "mark shows second");
  check((await updateProposal(workflow, repo, after!.suggestion, "third proposal", "author")).status === "updated", "change twice");
  after = await repo.entry(S1.id);
  check(after!.initialText === "first proposal", "initial kept");
  check((await updateProposal(workflow, repo, after!.suggestion, "first proposal", "author")).status === "updated", "restore");
  after = await repo.entry(S1.id);
  check(after!.initialText === undefined && after!.origin === undefined && !after!.update, "restore clears fields");
  check((await updateProposal(workflow, repo, after!.suggestion, "", "author")).status === "updated", "delete s1");
  after = await repo.entry(S1.id);
  check(after!.suggestion.suggestedText === "", "ledger delete s1");
  check((await updateProposal(workflow, repo, after!.suggestion, "first proposal", "author")).status === "updated", "restore from delete");
  after = await repo.entry(S1.id);
  check(after!.suggestion.suggestedText === "first proposal" && after!.initialText === undefined && after!.origin === undefined, "delete restore clears fields");
  check((await updateProposal(workflow, repo, after!.suggestion, "**old phrase**", "author")).status === "updated", "bold s1");
  after = await repo.entry(S1.id);
  check(after!.suggestion.suggestedText === "**old phrase**", "ledger bold s1");
  check((await updateProposal(workflow, repo, after!.suggestion, "*old phrase*", "author")).status === "updated", "italic s1");
  after = await repo.entry(S1.id);
  check(after!.suggestion.suggestedText === "*old phrase*", "ledger italic s1");
  check((await updateProposal(workflow, repo, after!.suggestion, "first proposal", "author")).status === "updated", "restore from formatting");
  after = await repo.entry(S1.id);
  check(after!.suggestion.suggestedText === "first proposal" && after!.initialText === undefined && after!.origin === undefined, "formatting restore clears fields");
  check((await proposalText(S2.id)) === "third cup", "neighbor s2 unchanged by s1 edits");
  check(JSON.stringify((await inspectDocument()).comments) === JSON.stringify(commentsBefore), "comments unchanged after s1 edits");
  check((await trackingMode()) === TRACK_ON, "tracking stays on after edits");

  const neighbor = (await repo.entry(S2.id))!.suggestion;
  check((await updateProposal(workflow, repo, neighbor, "fourth cup", "author")).status === "updated", "change s2");
  check((await proposalText(S2.id)) === "fourth cup", "mark shows s2 change");
  check((await proposalText(S1.id)) === "first proposal", "s1 unchanged");
  check((await undoOnce()) === true, "one undo succeeds");
  check((await proposalText(S2.id)) === "third cup", "one undo restores the mark");
  let neighborAfter = await repo.entry(S2.id);
  check(neighborAfter?.suggestion.suggestedText === "fourth cup", "ledger keeps card-sent text after undo");
  check((await updateProposal(workflow, repo, neighborAfter!.suggestion, "third cup", "author")).status === "updated", "align s2 after undo");

  await setTrackingMode("Off");
  check((await trackingMode()) === TRACK_OFF, "tracking set off");
  neighborAfter = await repo.entry(S2.id);
  check((await updateProposal(workflow, repo, neighborAfter!.suggestion, "off cup", "author")).status === "updated", "change s2 with tracking off");
  check((await proposalText(S2.id)) === "off cup", "mark shows tracking-off change");
  check((await trackingMode()) === TRACK_OFF, "tracking stays off after edit");
  neighborAfter = await repo.entry(S2.id);
  check((await updateProposal(workflow, repo, neighborAfter!.suggestion, "third cup", "author")).status === "updated", "restore s2 with tracking off");
  check((await proposalText(S2.id)) === "third cup", "mark restored with tracking off");
  check((await trackingMode()) === TRACK_OFF, "tracking still off after restore");
  await setTrackingMode("TrackAll");
  check((await trackingMode()) === TRACK_ON, "tracking restored on");

  const final = await inspectDocument();
  check(JSON.stringify(final.comments) === JSON.stringify(commentsBefore), "comments unchanged");
  check(
    JSON.stringify((final.tracked as string[]).filter((change) => change.endsWith(":Otra Autora"))) ===
      JSON.stringify(foreignBefore),
    "another author's change unchanged"
  );
  check((await proposalText(S1.id)) === "first proposal" && (await proposalText(S2.id)) === "third cup", "neighbors restored");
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
  check(evidence.tracked.some((change: string) => change.includes("Otra autora afuera.") && change.includes("Otra Autora")), "another author change persisted");
  const { repo, workflow } = production();
  await repo.restore();
  const entry = await repo.entry(S1.id);
  check(entry?.suggestion.suggestedText === "first proposal" && !entry.update, "ledger restored s1");
  check((await updateProposal(workflow, repo, entry!.suggestion, "after reopen", "author")).status === "updated", "edit after reopen");
  check((await proposalText(S1.id)) === "after reopen", "reopened edit shown");
  const edited = await repo.entry(S1.id);
  check((await updateProposal(workflow, repo, edited!.suggestion, "first proposal", "author")).status === "updated", "restore after reopen");
  const restored = await repo.entry(S1.id);
  check(restored?.suggestion.suggestedText === "first proposal" && restored.initialText === undefined, "reopen edit restored");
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
  for (const item of cases) {
    let card = (await repo.entry(item.id))!.suggestion;
    log(`EVIDENCE ${item.id} proposal=${JSON.stringify(await proposalText(item.id))}`);
    if (item.special) {
      const changed = await updateProposal(workflow, repo, card, "otra propuesta", "author");
      check(changed.status === "updated", `${item.id} changed`);
      card = (await repo.entry(item.id))!.suggestion;
      const restored = await updateProposal(workflow, repo, card, item.suggestedText, "author");
      check(restored.status === "updated", `${item.id} restored`);
      card = (await repo.entry(item.id))!.suggestion;
      const finalChange = await updateProposal(workflow, repo, card, "propuesta final", "author");
      check(finalChange.status === "updated", `${item.id} changed before resolution`);
      card = (await repo.entry(item.id))!.suggestion;
    }
    const result = item.action === "accept"
      ? await word.acceptSuggestion(card)
      : await word.rejectSuggestion(card);
    check(result.status === (item.action === "accept" ? "accepted" : "rejected"), `${item.id} ${item.action}`);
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


async function proposalText(id: string): Promise<string | undefined> {
  return Word.run(async (context) => {
    const controls = context.document.contentControls;
    controls.load("items/tag,items/text");
    await context.sync();
    const tag = `${STYLISTIC_TAG_PREFIX}track-change:${id}`;
    const control = controls.items.find((item) => item.tag === tag);
    return control ? control.text : undefined;
  });
}


async function trackingMode(): Promise<string> {
  return Word.run(async (context) => {
    context.document.load("changeTrackingMode");
    await context.sync();
    return String(context.document.changeTrackingMode);
  });
}

async function setTrackingMode(mode: "TrackAll" | "Off"): Promise<void> {
  await Word.run(async (context) => {
    context.document.changeTrackingMode =
      mode === "Off" ? Word.ChangeTrackingMode.off : Word.ChangeTrackingMode.trackAll;
    await context.sync();
  });
}

async function undoOnce(): Promise<boolean> {
  return Word.run(async (context) => {
    const result = context.document.undo(1);
    await context.sync();
    return result.value === true;
  });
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
