import { createSerialHostTaskQueue } from "./HostTaskQueue.helpers";
import type { HostTaskQueue } from "./HostTaskQueue.types";

/** Queue used until a host registers its own: serial and never slow. */
export const DEFAULT_HOST_TASK_QUEUE: HostTaskQueue = createSerialHostTaskQueue();

/** Holder of the registered queue; replaced by `setHostTaskQueue`. */
export const HOST_TASK_QUEUE_REGISTRY: { current: HostTaskQueue } = {
  current: DEFAULT_HOST_TASK_QUEUE,
};
