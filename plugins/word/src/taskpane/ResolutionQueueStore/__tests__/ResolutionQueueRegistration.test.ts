import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { enqueueHostTask, useHostTasksSlow, whenHostTasksIdle } from "@stylistic/ui";
import { registerWordTaskQueue } from "../ResolutionQueueStore";

/** Renders what the results panel reads from the host queue: whether Word is slow. */
function renderSlowFlag(): string {
  function Probe(): React.JSX.Element {
    return React.createElement("span", null, String(useHostTasksSlow()));
  }
  return renderToStaticMarkup(React.createElement(Probe));
}

describe("registerWordTaskQueue", () => {
  it("runs the pane's jobs on the serial Word queue", async () => {
    registerWordTaskQueue();
    const order: string[] = [];
    let release!: () => void;
    const first = enqueueHostTask(
      () =>
        new Promise<void>((resolve) => {
          release = () => {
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

    release();
    await Promise.all([first, second]);
    await whenHostTasksIdle();

    expect(order).toEqual(["first", "second"]);
  });

  it("lets the pane read the slow-job flag of the Word queue", () => {
    registerWordTaskQueue();

    // Server rendering reads the store's initial state: no job is slow when the pane opens.
    expect(renderSlowFlag()).toContain("false");
  });
});
