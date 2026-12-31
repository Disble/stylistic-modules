import type { AskInquiry, InquiryReply } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";
import { flushPromises } from "../../../__tests__/HookRuntimeTestHelper";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: () => () =>
    new Proxy({}, { get: (_target, key) => (typeof key === "string" ? key : "") }),
  mergeClasses: (...classes: unknown[]) =>
    classes
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" "),
  tokens: new Proxy({}, { get: () => "" }),
}));

// The real store and its actions; only the React subscription is replaced by a plain read.
vi.mock("../../../ResultsPanelStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../ResultsPanelStore")>();
  return {
    ...actual,
    useResultsPanelStore: (
      selector: (state: ReturnType<typeof actual.getResultsPanelState>) => unknown
    ) => selector(actual.getResultsPanelState()),
  };
});

import {
  getResultsPanelState,
  openResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  setResultsPanelInquiryModel,
} from "../../../ResultsPanelStore";
import {
  ask,
  deferred,
  open,
  press,
  referenceOf,
  render,
  textOf,
  write,
} from "./InquiryPanelTestHelper";

/** The pending line label an older hub gets while no step arrived. */
const WRITING_LABEL = "Escribiendo la respuesta…";

/** Finds the hidden label of the question field. */
function questionLabel(tree: AnyElement): AnyElement {
  const [label] = findElements(
    tree,
    (element) => element.type === "label" && element.props.htmlFor === "inquiry-question"
  );
  if (!label) {
    throw new Error("No label was found for the question field.");
  }
  return label;
}

describe("InquiryPanel", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  it("renders nothing while no inquiry is open", () => {
    expect(render().current).toBeNull();
  });

  it("opens on the reference and a focused question with a screen-reader label and the placeholder inside", async () => {
    const inquire = vi.fn<AskInquiry>();
    await open(inquire);
    const tree = render().current;
    const question = getByTestId(tree, "inquiry-question");
    const textarea = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(textarea);

    expect(referenceOf(tree).props).toMatchObject({ card: { id: "a" }, isOpen: true });
    expect(textarea.focus).toHaveBeenCalledTimes(1);
    expect(question.props.placeholder).toBe("Pregunta sobre este cambio");
    const label = questionLabel(tree);
    expect(textOf(label)).toBe("Pregunta sobre este cambio");
    expect(label.props.className).toContain("srOnly");
    expect(getByTestId(tree, "inquiry-send").props).toMatchObject({
      "aria-label": "Enviar pregunta",
      disabled: true,
      type: "button",
    });
    expect(findByTestId(tree, "inquiry-model")).toHaveLength(0);
    expect(inquire).not.toHaveBeenCalled();
  });

  it("leaves the conversation empty before the first question, without demo copy", async () => {
    await open(vi.fn<AskInquiry>());
    const tree = render().current;

    expect(textOf(tree)).not.toContain(
      "Escribe tu pregunta sobre este cambio. Aún no se ha enviado nada."
    );
    expect(findByTestId(tree, "inquiry-asked")).toHaveLength(0);
  });

  it("limits the question to what the hub takes, so no longer draft can be pasted", async () => {
    await open(vi.fn<AskInquiry>());

    expect(getByTestId(render().current, "inquiry-question").props.maxLength).toBe(4000);
  });

  it("folds and unfolds the reference when the author asks, without touching the draft", async () => {
    await open(vi.fn<AskInquiry>());
    write("A medias");
    const panel = render();

    referenceOf(panel.current).props.onToggle();
    expect(referenceOf(panel.current).props.isOpen).toBe(false);

    referenceOf(panel.current).props.onToggle();
    expect(referenceOf(panel.current).props.isOpen).toBe(true);
    expect(getByTestId(panel.current, "inquiry-question").props.value).toBe("A medias");
  });

  it("starts folded on a conversation already begun, and the author can unfold it", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." }));
    await ask("¿Por qué?");
    const reopened = render();
    expect(referenceOf(reopened.current).props.isOpen).toBe(false);

    referenceOf(reopened.current).props.onToggle();

    expect(referenceOf(reopened.current).props.isOpen).toBe(true);
    expect(findByTestId(reopened.current, "inquiry-asked")).toHaveLength(1);
  });

  it("sends with Enter, breaks the line with Shift+Enter, and ignores an empty question", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." });
    await open(inquire);

    expect(press("Enter")).toBe(true);
    write("¿Por qué?");
    expect(press("Enter", true)).toBe(false);
    expect(press("a")).toBe(false);
    expect(inquire).not.toHaveBeenCalled();

    expect(press("Enter")).toBe(true);
    expect(inquire).toHaveBeenCalledTimes(1);
  });

  it("disables Enviar and ignores Enter or clicks while access is undecided or refused, then sends only on request after a regrant", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." });
    let deny: (allowed: boolean) => void = () => undefined;
    let regrant: (allowed: boolean) => void = () => undefined;
    const canInquire = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (deny = resolve)))
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (regrant = resolve)));
    await open(inquire, canInquire);
    write("¿Por qué?");

    refreshResultsPanelInquiries();
    const pending = render();
    expect(getByTestId(pending.current, "inquiry-send").props.disabled).toBe(true);
    press("Enter");
    getByTestId(pending.current, "inquiry-send").props.onClick();
    expect(inquire).not.toHaveBeenCalled();

    deny(false);
    await flushPromises();
    const denied = render();
    expect(getByTestId(denied.current, "inquiry-send").props.disabled).toBe(true);
    press("Enter");
    getByTestId(denied.current, "inquiry-send").props.onClick();
    expect(inquire).not.toHaveBeenCalled();
    expect(getByTestId(denied.current, "inquiry-question").props.value).toBe("¿Por qué?");

    refreshResultsPanelInquiries();
    press("Enter");
    expect(inquire).not.toHaveBeenCalled();
    regrant(true);
    await flushPromises();
    const granted = render();
    expect(getByTestId(granted.current, "inquiry-send").props.disabled).toBe(false);
    expect(getByTestId(granted.current, "inquiry-question").props.value).toBe("¿Por qué?");
    expect(inquire).not.toHaveBeenCalled();
    getByTestId(granted.current, "inquiry-send").props.onClick();
    expect(inquire).toHaveBeenCalledTimes(1);
  });

  it("shows the question and a running activity line while the hub answers, keeping the field in place", async () => {
    const late = deferred<InquiryReply>();
    await open(() => late.promise);
    write(" ¿Por qué? ");

    const panel = render();
    getByTestId(panel.current, "inquiry-send").props.onClick();

    expect(findByTestId(render().current, "inquiry-asked").map(textOf)).toEqual(["¿Por qué?"]);
    const waiting = render().current;
    expect(findByTestId(waiting, "inquiry-live-step")).toHaveLength(1);
    expect(textOf(getByTestId(waiting, "inquiry-live-step"))).toContain(WRITING_LABEL);
    expect(textOf(waiting)).not.toContain("Esperando la respuesta…");
    expect(textOf(waiting)).not.toContain("Actividad (");
    expect(getByTestId(render().current, "inquiry-question").props).toMatchObject({
      value: "",
    });
    expect(getByTestId(render().current, "inquiry-stop").props).toMatchObject({
      "aria-label": "Detener respuesta",
      title: "Detener respuesta",
      type: "button",
    });
    expect(referenceOf(panel.current).props.isOpen).toBe(false);
    referenceOf(render().current).props.onToggle();
    expect(referenceOf(render().current).props.isOpen).toBe(false);

    late.resolve({ threadId: "t", answer: "<b>Se repite.</b>\nDos veces." });
    await flushPromises();

    expect(findByTestId(render().current, "inquiry-live-step")).toHaveLength(0);
    expect(findByTestId(render().current, "inquiry-asked").map(textOf)).toEqual(["¿Por qué?"]);
    expect(findByTestId(render().current, "inquiry-cited").map(textOf).join("\n")).toBe(
      "Se repite.\nDos veces."
    );
  });

  it("adds each follow-up below and scrolls a new question to 8px above its bubble", async () => {
    const inquire = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce({ threadId: "t", answer: "Uno." })
      .mockResolvedValueOnce({ threadId: "t", answer: "Dos." });
    await open(inquire);
    await ask("¿Primera?");
    await ask("¿Segunda?");
    const tree = render().current;
    const asked = findByTestId(tree, "inquiry-asked");
    const last = asked[asked.length - 1];
    const bubble = { scrollIntoView: vi.fn() };
    const ref = (last as unknown as { ref?: (element: unknown) => void }).ref;

    expect(findByTestId(tree, "inquiry-cited").map(textOf).join("\n")).toBe("Uno.\nDos.");
    expect(typeof ref).toBe("function");
    ref?.(bubble);
    ref?.(null);
    expect(bubble.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(inquire).toHaveBeenLastCalledWith({ threadId: "t", question: "¿Segunda?" });
  });

  it("keeps finished steps and advances the running elapsed time on screen between polls", async () => {
    const pending = deferred<InquiryReply>();
    const progress = vi.fn().mockResolvedValue([
      { kind: "search_rae", state: "ok", durationMs: 1400, query: "palabra" },
      { kind: "write_answer", state: "running", durationMs: 200 },
    ]);
    await open(vi.fn<AskInquiry>().mockReturnValue(pending.promise), undefined, undefined, {
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
    });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    write("¿Por qué?");
    press("Enter");
    await vi.advanceTimersByTimeAsync(500);

    const tree = render().current;
    expect(findByTestId(tree, "inquiry-activity-line").map(textOf)).toEqual([
      "Buscó «palabra» en la RAE · 1,4 s",
    ]);
    const live = getByTestId(tree, "inquiry-live-step");
    expect(textOf(live)).toContain(WRITING_LABEL);
    expect(textOf(live)).toContain("0,2 s");

    await vi.advanceTimersByTimeAsync(300);
    expect(textOf(getByTestId(render().current, "inquiry-live-step"))).toContain("0,5 s");

    pending.resolve({ threadId: "t", answer: "Sí." });
    await vi.advanceTimersByTimeAsync(0);
  });

  it("shows the connection notice with help and a retry without any error line", async () => {
    await open(() => Promise.reject(new Error("offline")));
    await ask(" ¿Por qué? ");
    const tree = render().current;

    expect(findByTestId(tree, "inquiry-error")).toHaveLength(0);
    const notice = getByTestId(tree, "inquiry-notice");
    expect(notice.props["data-kind"]).toBe("connection");
    expect(textOf(notice)).toContain("Se cortó la conexión");
    expect(textOf(notice)).toContain("Comprueba la red y que el Hub siga abierto.");
    expect(textOf(getByTestId(tree, "inquiry-retry"))).toContain("Reintentar");
    expect(getByTestId(tree, "inquiry-question").props.value).toBe("");
    expect(getByTestId(tree, "inquiry-send").props.disabled).toBe(true);
    expect(findByTestId(tree, "inquiry-attempt")).toHaveLength(1);
  });

  it("offers the announced models in their two groups, shows the temporary scope and returns to Workflow", async () => {
    await open(vi.fn<AskInquiry>(), undefined, undefined, {
      inquiryAvailability: () =>
        Promise.resolve({
          available: true,
          progress: false,
          models: [
            { id: "a/one", name: "Uno" },
            { id: "b/two", name: "Dos" },
          ],
          defaultModel: "b/two",
        }),
    });
    const tree = render().current;
    const select = getByTestId(tree, "inquiry-model");

    expect(select.type).toBe("select");
    expect(select.props.value).toBe("b/two");
    expect(
      findElements(select, (element) => element.type === "optgroup").map(
        (group) => group.props.label
      )
    ).toEqual(["Predeterminado del Workflow", "Solo en esta consulta"]);
    expect(findElements(select, (element) => element.type === "option").map(textOf)).toEqual([
      "Dos (Workflow)",
      "Uno",
    ]);

    select.props.onChange({ target: { value: "a/one" } });
    expect(getResultsPanelState().inquiry?.selectedModel).toBe("a/one");

    const updated = render().current;
    expect(getByTestId(updated, "inquiry-model").props.value).toBe("a/one");
    expect(textOf(getByTestId(updated, "inquiry-model-scope"))).toBe(
      "Solo en esta consulta.Volver al del Workflow"
    );
    getByTestId(updated, "inquiry-model-back").props.onClick();
    expect(getResultsPanelState().inquiry?.selectedModel).toBe("b/two");
    expect(findByTestId(render().current, "inquiry-model-scope")).toHaveLength(0);
    expect(getByTestId(render().current, "inquiry-send").props).toMatchObject({
      "aria-label": "Enviar pregunta",
      type: "button",
    });
  });

  it("stops with the stop button, keeps the field writable for the next draft and shows the stopped notice", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    await open(inquire);
    write("¿Por qué?");
    const panel = render();
    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(field);
    field.focus.mockClear();

    getByTestId(panel.current, "inquiry-send").props.onClick();
    const waiting = render().current;
    expect(findByTestId(waiting, "inquiry-send")).toHaveLength(0);
    const stop = getByTestId(waiting, "inquiry-stop");
    expect(stop.props).toMatchObject({
      "aria-label": "Detener respuesta",
      title: "Detener respuesta",
      type: "button",
    });
    write("Siguiente borrador");
    expect(press("Enter")).toBe(true);
    expect(inquire).toHaveBeenCalledTimes(1);
    expect(getResultsPanelState().inquiry?.draft).toBe("Siguiente borrador");

    getByTestId(render().current, "inquiry-stop").props.onClick();
    expect(field.focus).toHaveBeenCalled();
    const stopped = render().current;
    expect(textOf(getByTestId(stopped, "inquiry-notice"))).toContain("Detuviste la respuesta");
    expect(getByTestId(stopped, "inquiry-question").props.value).toBe("Siguiente borrador");
    expect(findByTestId(stopped, "inquiry-attempt")).toHaveLength(1);
    late.resolve({ threadId: "t", answer: "Tarde." });
    await flushPromises();
    expect(findByTestId(render().current, "inquiry-cited")).toHaveLength(0);
  });

  it("shows the partial text while waiting, then the quota notice offers Cambiar modelo and a model change updates retry", async () => {
    const first = deferred<InquiryReply>();
    const progress = vi.fn().mockResolvedValue({
      steps: [{ kind: "write_answer", state: "running", durationMs: 300 }],
      partial: "Avance **parcial** [1].",
    });
    await open(vi.fn<AskInquiry>().mockReturnValue(first.promise), undefined, undefined, {
      inquiryAvailability: () =>
        Promise.resolve({
          available: true,
          progress: true,
          models: [
            { id: "a/one", name: "Uno", provider: "Proveedor A" },
            { id: "b/two", name: "Dos", provider: "Proveedor B" },
          ],
          defaultModel: "a/one",
        }),
      inquiryProgress: progress,
    });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    write("¿Por qué?");
    press("Enter");
    await vi.advanceTimersByTimeAsync(500);
    const waiting = render().current;
    expect(textOf(getByTestId(waiting, "inquiry-pending-partial"))).toBe("Avance parcial.");

    first.reject({ code: "quota" });
    await vi.advanceTimersByTimeAsync(0);
    const failed = render().current;
    expect(textOf(getByTestId(failed, "inquiry-partial"))).toContain("Respuesta incompleta");
    expect(textOf(getByTestId(failed, "inquiry-partial"))).toContain("Avance parcial.");
    expect(textOf(getByTestId(failed, "inquiry-attempt-toggle"))).toBe(
      "Sin terminar · Uno · 0,3 s"
    );
    const notice = getByTestId(failed, "inquiry-notice");
    expect(textOf(notice)).toContain("Cuota de Proveedor A agotada");
    expect(textOf(notice)).toContain(
      "Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub."
    );
    expect(textOf(getByTestId(failed, "inquiry-change-model"))).toBe("Cambiar modelo");
    expect(textOf(getByTestId(failed, "inquiry-announcer"))).toBe(
      "Cuota de Proveedor A agotada. La respuesta quedó incompleta. Puedes reintentar."
    );
    const select = getByTestId(failed, "inquiry-model");
    const picker = { focus: vi.fn(), showPicker: vi.fn() };
    (select as unknown as { ref: (element: unknown) => void }).ref?.(picker);
    getByTestId(failed, "inquiry-change-model").props.onClick();
    expect(picker.focus).toHaveBeenCalledTimes(1);
    expect(picker.showPicker).toHaveBeenCalledTimes(1);

    setResultsPanelInquiryModel("b/two");
    const changed = render().current;
    expect(findByTestId(changed, "inquiry-change-model")).toHaveLength(0);
    const changedNotice = getByTestId(changed, "inquiry-notice");
    expect(textOf(changedNotice)).not.toContain(
      "Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub."
    );
    expect(textOf(getByTestId(changed, "inquiry-retry"))).toContain("Reintentar con Dos");
    expect(textOf(getByTestId(changed, "inquiry-announcer"))).toBe("Reintentar usará Dos.");
  });

  it("returns to the card with the back button or Escape, from any part of the panel", async () => {
    await open(vi.fn<AskInquiry>());
    const tree = render().current;
    const [back] = findElements(
      tree,
      (element) => element.props["aria-label"] === "Volver a la tarjeta"
    );
    back.props.onClick();
    expect(getResultsPanelState()).toMatchObject({ inquiry: undefined, inquiryReturnCardId: "a" });

    openResultsPanelInquiry("a");
    render().current.props.onKeyDown({ key: "a" });
    expect(getResultsPanelState().inquiry).toBeDefined();
    render().current.props.onKeyDown({ key: "Escape" });
    expect(getResultsPanelState().inquiry).toBeUndefined();
  });
});
