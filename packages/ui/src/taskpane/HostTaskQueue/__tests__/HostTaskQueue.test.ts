import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOST_TASK_QUEUE } from "../HostTaskQueue.constants";
import {
  enqueueHostTask,
  setHostTaskQueue,
  useHostTasksSlow,
  whenHostTasksIdle,
} from "../HostTaskQueue";

describe("HostTaskQueue", () => {
  afterEach(() => {
    setHostTaskQueue(DEFAULT_HOST_TASK_QUEUE);
  });

  it("runs jobs one at a time in queue order and is never slow until a host registers its queue", async () => {
    const order: string[] = [];
    let releaseFirst!: () => void;
    const first = enqueueHostTask(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            order.push("first");
            resolve();
          };
        })
    );
    const second = enqueueHostTask(async () => {
      order.push("second");
    });
    await Promise.resolve();
    expect(order).toEqual([]);

    releaseFirst();
    await Promise.all([first, second]);
    await whenHostTasksIdle();

    expect(order).toEqual(["first", "second"]);
    expect(useHostTasksSlow()).toBe(false);
  });

  it("waits for jobs queued while it waits", async () => {
    const order: string[] = [];
    const first = enqueueHostTask(async () => {
      order.push("first");
    });
    const idle = whenHostTasksIdle().then(() => order.push("idle"));
    const second = enqueueHostTask(async () => {
      order.push("second");
    });

    await Promise.all([first, second, idle]);

    expect(order).toEqual(["first", "second", "idle"]);
  });

  it("keeps the queue going after a job fails", async () => {
    const failed = enqueueHostTask(() => Promise.reject(new Error("boom")));
    const after = vi.fn().mockResolvedValue(undefined);

    await expect(failed).rejects.toThrow("boom");
    await enqueueHostTask(after);

    expect(after).toHaveBeenCalledTimes(1);
  });

  it("forwards every call to the registered queue", async () => {
    const queue = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      whenIdle: vi.fn().mockResolvedValue(undefined),
      useIsSlow: vi.fn().mockReturnValue(true),
    };
    const job = vi.fn().mockResolvedValue(undefined);
    setHostTaskQueue(queue);

    await enqueueHostTask(job);
    await whenHostTasksIdle();

    expect(queue.enqueue).toHaveBeenCalledWith(job);
    expect(queue.whenIdle).toHaveBeenCalledTimes(1);
    expect(useHostTasksSlow()).toBe(true);
  });
});
