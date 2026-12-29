import type { AskInquiry } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findByTestId, findElements, getByTestId } from "../../../__tests__/ElementTreeTestHelper";
import { flushPromises } from "../../../__tests__/HookRuntimeTestHelper";
import { deferred } from "../../../__tests__/TaskpaneTestHelper";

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
  allowResultsPanelInquiryWeb,
  getResultsPanelState,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
} from "../../../ResultsPanelStore";
import { ask, open, render, SOURCED_REPLY, textOf, write } from "./InquiryPanelTestHelper";

describe("InquiryPanel sources and web permission", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("turns citations into named buttons that open that turn's sources and focus the chosen source", async () => {
    const openExternal = vi.fn();
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Razón [1], otra [2] y [9].",
      }),
      undefined,
      openExternal
    );
    await ask("¿Por qué?");
    const panel = render();
    const tree = panel.current;
    const citations = findByTestId(tree, "inquiry-citation");

    expect(citations.map((citation) => citation.props["aria-label"])).toEqual([
      "Ver fuente 1: Manual sintético",
      "Ver fuente 2: Página sintética",
    ]);
    expect(textOf(getByTestId(tree, "inquiry-answer"))).toBe("Razón [1], otra [2] y [9].");
    expect(textOf(getByTestId(tree, "inquiry-sources-toggle"))).toBe("Fuentes (2)");
    expect(getByTestId(tree, "inquiry-sources-toggle").props["aria-expanded"]).toBe(false);
    expect(findByTestId(tree, "inquiry-source")).toHaveLength(0);

    citations[0].props.onClick();
    const opened = panel.current;
    expect(getByTestId(opened, "inquiry-sources-toggle").props["aria-expanded"]).toBe(true);
    const sources = findByTestId(opened, "inquiry-source");
    expect(sources).toHaveLength(2);
    expect(textOf(sources[0])).toContain("[1]");
    expect(textOf(sources[0])).toContain("Manual sintético");
    expect(textOf(sources[0])).toContain("Fuente especializada");
    expect(textOf(sources[0])).toContain("Ver original");
    expect(textOf(sources[0])).not.toContain("Consultada");
    expect(textOf(sources[1])).toContain("Página web");
    expect(textOf(sources[1])).toContain("Consultada");
    expect(textOf(sources[1])).toContain("10/03/2026");
    const focus = { focus: vi.fn() };
    const sourceRef = (sources[0] as unknown as { ref?: (element: unknown) => void }).ref;
    sourceRef?.(focus);
    sourceRef?.(null);
    expect(focus.focus).toHaveBeenCalledTimes(1);
    const [exchange] = findByTestId(opened, "inquiry-exchange");
    (exchange as unknown as { ref?: (element: unknown) => void }).ref?.(null);

    const [original] = findElements(
      sources[1],
      (element) => element.props["data-testid"] === "inquiry-source-original"
    );
    original.props.onClick();
    expect(openExternal).toHaveBeenCalledWith("http://example.org/2");
  });

  it("leaves a source with a non-http link visible but opens nothing for it", async () => {
    const openExternal = vi.fn();
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Fuente [1].",
        sources: [
          {
            number: 1,
            title: "Sintética",
            url: "javascript:alert(1)",
            kind: "web" as const,
            consultedAt: "fecha sin formato",
          },
        ],
        activity: [],
        webSuggested: false,
      }),
      undefined,
      openExternal
    );
    await ask("¿Por qué?");
    const panel = render();
    getByTestId(panel.current, "inquiry-sources-toggle").props.onClick();
    const source = getByTestId(panel.current, "inquiry-source");
    expect(textOf(source)).toContain("fecha sin formato");
    const [original] = findElements(
      source,
      (element) => element.props["data-testid"] === "inquiry-source-original"
    );
    original.props.onClick();

    expect(openExternal).not.toHaveBeenCalled();
  });

  it("shows the activity summary collapsed and lists labeled lines, including failures, when opened", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY));
    await ask("¿Por qué?");
    const panel = render();
    const toggle = getByTestId(panel.current, "inquiry-activity-toggle");
    const ordered = findElements(
      panel.current,
      (element) =>
        element.props["data-testid"] === "inquiry-activity-toggle" ||
        element.props["data-testid"] === "inquiry-answer"
    );
    expect(ordered.map((element) => element.props["data-testid"])).toEqual([
      "inquiry-activity-toggle",
      "inquiry-answer",
    ]);

    expect(toggle.props["aria-expanded"]).toBe(false);
    expect(textOf(toggle)).toBe("Actividad (2)");
    expect(findByTestId(panel.current, "inquiry-activity-line")).toHaveLength(0);

    toggle.props.onClick();
    const lines = findByTestId(panel.current, "inquiry-activity-line");
    expect(getByTestId(panel.current, "inquiry-activity-toggle").props["aria-expanded"]).toBe(true);
    expect(lines.map(textOf)).toEqual([
      "Buscó «palabra» en la RAE",
      "No se pudo completar: buscar «dato» en la web",
    ]);
    expect(lines[1].props["data-outcome"]).toBe("error");

    getByTestId(panel.current, "inquiry-activity-toggle").props.onClick();
    expect(findByTestId(panel.current, "inquiry-activity-line")).toHaveLength(0);
  });

  it("asks for web permission after the last answer and hides it on No buscar without losing focus or draft", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY);
    await open(inquire);
    await ask("¿Por qué?");
    write(" borrador ");
    const panel = render();
    const prompt = getByTestId(panel.current, "inquiry-web-prompt");

    expect(textOf(prompt)).toContain("¿Quieres que busque en la web?");
    expect(textOf(prompt)).toContain(
      "El permiso vale solo para esta pregunta. La búsqueda se envía a Exa."
    );
    expect(getByTestId(panel.current, "inquiry-allow-web").props.children).toBe("Buscar en la web");
    expect(getByTestId(panel.current, "inquiry-decline-web").props.children).toBe("No buscar");
    expect(getByTestId(panel.current, "inquiry-allow-web").props.appearance).toBeUndefined();
    expect(getByTestId(panel.current, "inquiry-decline-web").props.appearance).toBeUndefined();

    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(field);
    field.focus.mockClear();
    getByTestId(panel.current, "inquiry-decline-web").props.onClick();

    expect(field.focus).toHaveBeenCalledTimes(1);
    expect(inquire).toHaveBeenCalledTimes(1);
    const after = render().current;
    expect(findByTestId(after, "inquiry-web-prompt")).toHaveLength(0);
    expect(getByTestId(after, "inquiry-question").props.value).toBe(" borrador ");
    expect(getResultsPanelState().inquiry?.canAllowWeb).toBe(false);
  });

  it("searches the web in the same pending state, preserves the draft, and shows the allowed sentence", async () => {
    const late = deferred<typeof SOURCED_REPLY>();
    const inquire = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce(SOURCED_REPLY)
      .mockReturnValueOnce(late.promise);
    await open(inquire);
    await ask("¿Por qué?");
    write(" borrador ");
    const panel = render();
    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(field);
    field.focus.mockClear();

    getByTestId(panel.current, "inquiry-allow-web").props.onClick();

    expect(field.focus).toHaveBeenCalledTimes(1);
    expect(inquire).toHaveBeenCalledTimes(2);
    expect(getResultsPanelState().inquiry).toMatchObject({
      pending: true,
      pendingWeb: true,
      draft: " borrador ",
      canAllowWeb: false,
    });
    const pending = render().current;
    expect(findByTestId(pending, "inquiry-waiting")).toHaveLength(1);
    expect(getByTestId(pending, "inquiry-question").props).toMatchObject({
      readOnly: true,
      value: " borrador ",
    });
    expect(findByTestId(pending, "inquiry-asked")).toHaveLength(1);

    late.resolve({ ...SOURCED_REPLY, answer: "Con la web [1].", webSuggested: false });
    await flushPromises();
    const done = render().current;
    expect(getByTestId(done, "inquiry-web-allowed").props.children).toBe(
      "Permitiste buscar en la web para esta pregunta."
    );
    expect(findByTestId(done, "inquiry-asked")).toHaveLength(1);
    expect(getByTestId(done, "inquiry-question").props.value).toBe(" borrador ");
    expect(findByTestId(done, "inquiry-web-prompt")).toHaveLength(0);
  });

  it("hides the web prompt while access is undecided or denied and offers it again after a regrant", async () => {
    let deny: (allowed: boolean) => void = () => undefined;
    let regrant: (allowed: boolean) => void = () => undefined;
    const check = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (deny = resolve)))
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (regrant = resolve)));
    const inquire = vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY);
    await open(inquire, check);
    await ask("¿Por qué?");
    write(" borrador ");
    expect(findByTestId(render().current, "inquiry-web-prompt")).toHaveLength(1);

    refreshResultsPanelInquiries();
    expect(findByTestId(render().current, "inquiry-web-prompt")).toHaveLength(0);
    await allowResultsPanelInquiryWeb();
    expect(inquire).toHaveBeenCalledTimes(1);

    deny(false);
    await flushPromises();
    expect(findByTestId(render().current, "inquiry-web-prompt")).toHaveLength(0);
    await allowResultsPanelInquiryWeb();
    expect(inquire).toHaveBeenCalledTimes(1);

    refreshResultsPanelInquiries();
    await allowResultsPanelInquiryWeb();
    expect(inquire).toHaveBeenCalledTimes(1);
    regrant(true);
    await flushPromises();
    expect(findByTestId(render().current, "inquiry-web-prompt")).toHaveLength(1);
    expect(inquire).toHaveBeenCalledTimes(1);
  });

  it("offers the web prompt again after a failed search without losing the draft", async () => {
    const inquire = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce(SOURCED_REPLY)
      .mockRejectedValueOnce({ code: "no_model" })
      .mockResolvedValueOnce({ ...SOURCED_REPLY, answer: "Con la web.", webSuggested: false });
    await open(inquire);
    await ask("¿Por qué?");
    write(" borrador ");
    const panel = render();
    getByTestId(panel.current, "inquiry-allow-web").props.onClick();
    await flushPromises();
    const failed = render().current;

    expect(getByTestId(failed, "inquiry-error").props.children).toBe(
      "Selecciona un modelo para las consultas en Stylistic Hub."
    );
    expect(findByTestId(failed, "inquiry-web-prompt")).toHaveLength(1);
    expect(getByTestId(failed, "inquiry-question").props.value).toBe(" borrador ");
    expect(inquire).toHaveBeenCalledTimes(2);

    const retry = render();
    getByTestId(retry.current, "inquiry-allow-web").props.onClick();
    await flushPromises();
    expect(inquire).toHaveBeenCalledTimes(3);
    expect(inquire.mock.calls[2]).toStrictEqual([
      { threadId: "t", question: "¿Por qué?", allowWeb: true },
    ]);
    expect(findByTestId(render().current, "inquiry-web-allowed")).toHaveLength(1);
  });

  it("leaves a turn without sources, activity or web suggestion as before and renders no markup", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        threadId: "t",
        answer: "Respuesta <u>literal</u> y [1].",
      })
    );
    await ask("¿Por qué?");
    const tree = render().current;

    expect(textOf(getByTestId(tree, "inquiry-answer"))).toBe("Respuesta <u>literal</u> y [1].");
    expect(findByTestId(tree, "inquiry-citation")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-sources-toggle")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-activity-toggle")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-web-prompt")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-web-allowed")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-asked")).toHaveLength(1);
    const [log] = findElements(tree, (element) => element.props.role === "log");
    expect(log.props["aria-label"]).toBe("Conversación");
  });

  it("renders bold and italic from marks and bare tags as strong and em elements, with citations inside", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer:
          "**Fuerte [1]** y *énfasis* y <B>otra</B> y <strong><em>ambas</em></strong> y <em>más</em>.",
      })
    );
    await ask("¿Por qué?");
    const answer = getByTestId(render().current, "inquiry-answer");
    const strongs = findElements(answer, (element) => element.type === "strong");
    const ems = findElements(answer, (element) => element.type === "em");

    expect(textOf(answer)).toBe("Fuerte [1] y énfasis y otra y ambas y más.");
    expect(strongs.map(textOf)).toEqual(["Fuerte ", "[1]", "otra", "ambas"]);
    expect(ems.map(textOf)).toEqual(["énfasis", "ambas", "más"]);
    expect(findByTestId(answer, "inquiry-citation")).toHaveLength(1);
  });

  it("keeps executable or unknown tags as visible text without creating elements", async () => {
    const answerText =
      "<img src=x onerror=alert(1)> <b onclick=alert(1)>texto</b> <script>alert(1)</script>";
    await open(vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: answerText }));
    await ask("¿Por qué?");
    const answer = getByTestId(render().current, "inquiry-answer");

    expect(textOf(answer)).toBe(answerText);
    expect(
      findElements(answer, (element) =>
        ["img", "b", "script", "strong", "em"].includes(String(element.type))
      )
    ).toHaveLength(0);
    expect(
      findElements(
        answer,
        (element) =>
          element.props.dangerouslySetInnerHTML !== undefined ||
          element.props.onError !== undefined ||
          element.props.onClick !== undefined
      )
    ).toHaveLength(0);
  });
});
