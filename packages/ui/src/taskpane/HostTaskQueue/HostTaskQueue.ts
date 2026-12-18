import { HOST_TASK_QUEUE_REGISTRY } from "./HostTaskQueue.constants";
import type { HostTaskQueue } from "./HostTaskQueue.types";

/** Registers the queue the pane runs its document jobs through; the host does it once at start-up. */
export function setHostTaskQueue(queue: HostTaskQueue): void {
  HOST_TASK_QUEUE_REGISTRY.current = queue;
}

/** Queues one document job on the registered host queue. */
export function enqueueHostTask(job: () => Promise<void>): Promise<void> {
  return HOST_TASK_QUEUE_REGISTRY.current.enqueue(job);
}

/** Resolves once the registered host queue has settled every job. */
export function whenHostTasksIdle(): Promise<void> {
  return HOST_TASK_QUEUE_REGISTRY.current.whenIdle();
}

/** React hook: whether the registered host queue is running a slow job. */
export function useHostTasksSlow(): boolean {
  return HOST_TASK_QUEUE_REGISTRY.current.useIsSlow();
}
