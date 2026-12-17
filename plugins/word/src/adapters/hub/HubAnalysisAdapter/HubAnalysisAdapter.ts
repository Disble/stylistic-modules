/**
 * Hub Analysis Adapter — implements `IAnalysisPort` against Stylistic Hub API v1.
 *
 * One analysis covers every chunk of a request: it is started with
 * `POST /documents/{documentId}/analyses`, read with `GET /analyses/{id}`, and
 * canceled as a whole. Chunk ids are the chunk indexes as strings, so the
 * hub's per-chunk results map back to the add-in's chunks. Suggestion ids are
 * issued by the hub and stay unique for good.
 *
 * The document's title goes with the analysis only to a hub that accepts it;
 * the shared hub client (`@stylistic/hub-client`) reads the hub's version
 * first and leaves the title out when that version cannot be read. The same
 * client retries starting and reading an analysis after 1, 2 and 4 seconds.
 *
 * Every refusal is translated into `AnalysisRequestError` carrying the hub's
 * problem `detail`, so the taskpane can show the real cause.
 *
 * @module HubAnalysisAdapter
 */

import type { Hub } from "@stylistic/hub-client";
import type {
  AnalysisPass,
  AnalysisProgress,
  AnalysisReadiness,
  AnalysisRequest,
  AnalysisSnapshot,
  ChunkAnalysisResult,
} from "../../../domain/analysis/Analysis.types";
import { AnalysisRequestError } from "../../../domain/analysis/AnalysisRequestError";
import type { IAnalysisPort } from "../../../domain/ports";
import type { Suggestion } from "../../../domain/suggestion/Suggestion.types";
import type { HubAnalysis, HubChunk, HubSuggestion } from "./HubAnalysisAdapter.types";
import { readHubErrorDetail, readHubErrorStatus } from "../HubErrorParser.helpers";

/** Talks to the hub's analysis resources on behalf of the pipeline. */
export class HubAnalysisAdapter implements IAnalysisPort {
  constructor(private readonly hub: Hub) {}

  /** Asks the hub whether it can analyze; an unreachable hub is not ready. */
  async getReadiness(): Promise<AnalysisReadiness> {
    const readiness = await this.hub.status();
    return readiness.ready ? { ready: true } : { ready: false, reason: readiness.reason };
  }

  /**
   * Starts one analysis for every chunk of the request. The hub client reads the hub's version and
   * keeps the title (cut to the hub's limit) only for a hub that accepts it.
   */
  async startAnalysis(request: AnalysisRequest): Promise<AnalysisSnapshot> {
    const body = {
      genre: request.genre,
      ...(request.documentTitle ? { title: request.documentTitle } : {}),
      chunks: request.chunks.map((chunk) => ({ id: String(chunk.index), text: chunk.text })),
    };

    return this.toSnapshot(await this.call(() => this.hub.start(request.documentUuid, body)));
  }

  /** Reads the current state of an analysis. */
  async getAnalysis(analysisId: string): Promise<AnalysisSnapshot> {
    return this.toSnapshot(await this.call(() => this.hub.poll(analysisId)));
  }

  /** Cancels an analysis and every chunk still running in it. */
  async cancelAnalysis(analysisId: string): Promise<void> {
    await this.call(() => this.hub.cancel(analysisId));
  }

  /** Runs a hub request, translating any failure into `AnalysisRequestError`. */
  private async call<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      throw new AnalysisRequestError(readHubErrorDetail(error), readHubErrorStatus(error));
    }
  }

  /** Maps a hub analysis to the domain snapshot. */
  private toSnapshot(analysis: HubAnalysis): AnalysisSnapshot {
    return {
      analysisId: analysis.id,
      status: analysis.status,
      chunks: analysis.chunks.map((chunk) => this.toChunkResult(chunk)),
      progress: this.toProgress(analysis.progress),
      profile: analysis.profile,
    };
  }

  /**
   * Maps the hub's progress to the domain's. The contract leaves `progress` out when
   * nothing is running and types `pass` as a string: the waiting state ignores a pass
   * it does not know (`isAnalysisPass`).
   */
  private toProgress(progress: HubAnalysis["progress"]): AnalysisProgress | null {
    return progress ? { pass: progress.pass as AnalysisPass, section: progress.section } : null;
  }

  /** Maps one hub chunk back to the add-in chunk whose index is its id. */
  private toChunkResult(chunk: HubChunk): ChunkAnalysisResult {
    const result: ChunkAnalysisResult = {
      chunkIndex: Number.parseInt(chunk.id, 10),
      status: chunk.status,
      suggestions: chunk.suggestions.map((suggestion) => this.toSuggestion(suggestion)),
      dropped: chunk.dropped,
    };

    if (chunk.error !== undefined) {
      result.error = chunk.error;
    }

    return result;
  }

  /** Maps one hub suggestion to the domain suggestion. */
  private toSuggestion(raw: HubSuggestion): Suggestion {
    const suggestion: Suggestion = {
      id: raw.id,
      context: raw.context,
      anchor: raw.anchor,
      justification: raw.justification,
      category: raw.category,
      severity: raw.severity,
      type: raw.type,
    };

    if (raw.type === "track-change") {
      suggestion.suggestedText = raw.suggestedText;
    }

    return suggestion;
  }
}
