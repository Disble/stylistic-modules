import type { HostTaskQueue } from "./HostTaskQueue.types";

/**
 * Creates a queue that runs jobs strictly one at a time, in the order they were
 * queued. A failing job settles its own promise and never blocks the next one.
 * It never reports a slow job; a host with a slow-job notice registers its own queue.
 * @returns A queue with its own tail.
 */
export function createSerialHostTaskQueue(): HostTaskQueue {
  const tail = { promise: Promise.resolve() };

  const whenIdle = async (): Promise<void> => {
    const current = tail.promise;
    await current;
    if (current !== tail.promise) {
      await whenIdle();
    }
  };

  return {
    enqueue: (job) => {
      const run = tail.promise.then(job);
      tail.promise = run.catch(() => undefined);
      return run;
    },
    whenIdle,
    useIsSlow: () => false,
  };
}
