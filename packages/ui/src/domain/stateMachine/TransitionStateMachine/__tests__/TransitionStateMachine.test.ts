import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InvalidTransitionError } from "../InvalidTransitionError";
import { TransitionStateMachine } from "../TransitionStateMachine";

/** Transition table of a three-step lifecycle. */
const TRANSITIONS = { idle: ["running"], running: ["running", "done"], done: [] } as const;

/** States of the three-step lifecycle. */
type Step = keyof typeof TRANSITIONS;

/** Builds a machine over the three-step table, optionally with its own error type. */
function makeMachine(createError?: (from: Step, to: Step, allowed: readonly Step[]) => Error) {
  return new TransitionStateMachine<Step>({
    name: "Lifecycle",
    logTag: "Lifecycle",
    initial: "idle",
    transitions: TRANSITIONS,
    createError,
  });
}

describe("TransitionStateMachine", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("moves along the table and logs each real transition", () => {
    const machine = makeMachine();

    machine.transition("running");
    machine.transition("running");
    machine.transition("done");

    expect(machine.state).toBe("done");
    expect(console.log).toHaveBeenCalledTimes(2);
  });

  it("knows which transitions are valid from the current state", () => {
    const machine = makeMachine();

    expect(machine.canTransition("running")).toBe(true);
    expect(machine.canTransition("done")).toBe(false);
  });

  it("throws the default error for an invalid transition and keeps the state", () => {
    const machine = makeMachine();

    expect(() => machine.transition("done")).toThrow(InvalidTransitionError);
    expect(machine.state).toBe("idle");
  });

  it("throws the machine's own error when it configures one", () => {
    const machine = makeMachine((from, to) => new Error(`own ${from} ${to}`));

    expect(() => machine.transition("done")).toThrow("own idle done");
  });

  it("resets to the initial state from anywhere", () => {
    const machine = makeMachine();
    machine.transition("running");

    machine.reset();

    expect(machine.state).toBe("idle");
  });
});
