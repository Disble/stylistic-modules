import { setHostTaskQueue } from "@stylistic/ui";
import { WORD_QUEUE_TAIL, useResolutionQueueStore } from "./ResolutionQueueStore.constants";
import { runWatched } from "./ResolutionQueueStore.helpers";

/**
 * Runs Word jobs strictly one at a time, in the order they were queued.
 *
 * There is deliberately no timeout that releases the queue: an Office.js batch
 * is not transactional and may still finish in Word after a timeout, so starting
 * the next job early would break click order and could act on a half-done state.
 * A job that runs too long shows a notice instead, and the notice clears when
 * the job ends.
 */
export function enqueueWordTask(job: () => Promise<void>): Promise<void> {
  const run = WORD_QUEUE_TAIL.promise.then(() => runWatched(job));
  WORD_QUEUE_TAIL.promise = run.catch(() => undefined);
  return run;
}

/** Resolves once every queued job has settled, including jobs queued while waiting. */
export async function whenWordTasksIdle(): Promise<void> {
  const tail = WORD_QUEUE_TAIL.promise;
  await tail;
  if (tail !== WORD_QUEUE_TAIL.promise) {
    await whenWordTasksIdle();
  }
}

/**
 * Makes the serial Word queue the one the shared pane runs its Accept/Reject jobs
 * through. The host calls it before the pane first renders, so the slow-job hook
 * the pane reads never changes between renders.
 */
export function registerWordTaskQueue(): void {
  setHostTaskQueue({
    enqueue: enqueueWordTask,
    whenIdle: whenWordTasksIdle,
    useIsSlow: () => useResolutionQueueStore((queue) => queue.isWordSlow),
  });
}
