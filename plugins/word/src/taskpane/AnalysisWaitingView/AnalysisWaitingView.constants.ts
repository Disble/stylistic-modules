import type { AnalysisPass } from "../../domain/analysis/Analysis.types";
import type { JourneyNodeView } from "./AnalysisWaitingView.types";

/** The journey node each pass of the hub sits on. */
export const NODE_BY_PASS: Readonly<Record<AnalysisPass, JourneyNodeView["id"]>> = {
  "static-check": "checks",
  instructions: "instructions",
  correction: "correction",
};

/** Category keys in the order the reading rotation visits them. */
export const FOCUS_ORDER: readonly string[] = [
  "estilo",
  "puntuacion",
  "lexico",
  "gramatica",
  "tipografia",
  "ortografia",
];

/** How long the reading rotation stays on one category. */
export const FOCUS_ROTATION_MS = 2600;

/** Categories of the "+1" notices, in the order they appear; the sequence repeats. */
export const BEAT_SEQUENCE: readonly string[] = [
  "ortografia",
  "puntuacion",
  "estilo",
  "lexico",
  "gramatica",
  "puntuacion",
  "estilo",
  "tipografia",
  "lexico",
  "ortografia",
  "estilo",
  "puntuacion",
  "gramatica",
  "lexico",
  "estilo",
  "tipografia",
  "puntuacion",
  "ortografia",
  "estilo",
  "lexico",
];

/** Milliseconds from the previous notice to each notice of the sequence: uneven, but fixed. */
const BEAT_GAPS_MS: readonly number[] = BEAT_SEQUENCE.map(
  (_category, index) => 1400 + ((index * 37) % 11) * 250
);

/** Milliseconds a "+1" notice stays on screen. */
export const TOAST_VISIBLE_MS = 1800;

/** Where the quill rests, to the right of the page. */
export const QUILL_REST = { x: 238, y: 168 } as const;

/** Scale of the stage while Word marks, to leave room for the card. */
export const MARKING_STAGE_SCALE = 0.7;

/** Lines of the page the sketch marks and the marked suggestions fall on. */
export const PAGE_MARKS: ReadonlyArray<{ x: number; y: number; width: number }> = [
  80, 98, 116, 134,
].flatMap((y) => [0, 1, 2, 3, 4].map((column) => ({ x: 128 + column * 13, y, width: 9 })));

/** Milliseconds from the start of the writing section to each "+1" notice, repeating every period. */
export const BEAT_TIMES_MS: readonly number[] = BEAT_GAPS_MS.reduce<number[]>(
  (times, gap) => [...times, (times[times.length - 1] ?? 0) + gap],
  []
);

/** Milliseconds one full pass of the notice sequence takes. */
export const BEAT_PERIOD_MS: number = BEAT_TIMES_MS[BEAT_TIMES_MS.length - 1];
