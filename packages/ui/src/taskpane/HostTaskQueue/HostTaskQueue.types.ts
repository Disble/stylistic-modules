/**
 * The serial queue a host (Word, Obsidian) runs its document jobs through, so
 * the pane's Accept/Reject clicks reach the document in the order they were made.
 */
export type HostTaskQueue = Readonly<{
  /** Queues one job behind every earlier job and resolves when it settles. */
  enqueue: (job: () => Promise<void>) => Promise<void>;
  /** Resolves once every queued job has settled, including jobs queued while waiting. */
  whenIdle: () => Promise<void>;
  /** React hook: whether the running job has taken long enough to warn the author. */
  useIsSlow: () => boolean;
}>;
