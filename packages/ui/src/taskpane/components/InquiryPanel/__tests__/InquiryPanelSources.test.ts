import type { AskInquiry, InquiryStep } from "@stylistic/core";
import { GlobeRegular } from "@fluentui/react-icons";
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
  allowResultsPanelInquiryWeb,
  getResultsPanelState,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
} from "../../../ResultsPanelStore";
import {
  ask,
  deferred,
  open,
  render,
  SOURCED_REPLY,
  textOf,
  write,
} from "./InquiryPanelTestHelper";

/** Joins the rendered answer paragraphs into one string. */
function answerText(tree: AnyElement): string {
  return findByTestId(tree, "inquiry-cited").map(textOf).join("\n");
}

describe("InquiryPanel sources and web permission", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("turns citations into buttons that mark the citation, its passage and its source and focus the chosen source", async () => {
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
    expect(answerText(tree)).toBe("Razón[1], otra[2] y [9].");
    expect(findByTestId(tree, "inquiry-keep").map(textOf)).toEqual(["Razón[1]", "otra[2]"]);
    expect(textOf(getByTestId(tree, "inquiry-sources-toggle"))).toBe("Fuentes (2)");
    expect(getByTestId(tree, "inquiry-sources-toggle").props["aria-expanded"]).toBe(false);
    expect(findByTestId(tree, "inquiry-source")).toHaveLength(0);
    const claimsBefore = findByTestId(tree, "inquiry-claim");
    const citationElement = { focus: vi.fn() };
    (citations[0] as unknown as { ref?: (element: unknown) => void }).ref?.(citationElement);

    citations[0].props.onClick();
    const opened = panel.current;
    expect(getByTestId(opened, "inquiry-sources-toggle").props["aria-expanded"]).toBe(true);
    const openedCitations = findByTestId(opened, "inquiry-citation");
    expect(openedCitations[0].props["aria-current"]).toBe("true");
    expect(openedCitations[1].props["aria-current"]).toBeUndefined();
    const claimsAfter = findByTestId(opened, "inquiry-claim");
    expect(claimsAfter[0].props.className).not.toBe(claimsBefore[0].props.className);
    expect(claimsAfter[1].props.className).toBe(claimsBefore[1].props.className);

    const sources = findByTestId(opened, "inquiry-source");
    expect(sources).toHaveLength(2);
    expect(sources[0].props["aria-current"]).toBe("true");
    expect(sources[1].props["aria-current"]).toBeUndefined();
    expect(textOf(sources[0])).toContain("[1]");
    expect(textOf(sources[0])).toContain("Manual sintético");
    expect(textOf(sources[0])).toContain("Fuente especializada");
    expect(textOf(sources[0])).toContain("Volver al pasaje");
    expect(textOf(sources[0])).toContain("Ver original");
    expect(textOf(sources[0])).not.toContain("Consultada");
    expect(textOf(sources[1])).toContain("Página web · Consultada 10/03/2026");
    expect(textOf(sources[0])).toContain("Fuente especializada");
    expect(textOf(sources[0])).not.toContain("Consultada");
    const focus = { focus: vi.fn() };
    const sourceRef = (sources[0] as unknown as { ref?: (element: unknown) => void }).ref;
    sourceRef?.(focus);
    sourceRef?.(null);
    expect(focus.focus).toHaveBeenCalledTimes(1);

    const [returnButton] = findElements(
      sources[0],
      (element) => element.props["data-testid"] === "inquiry-source-return"
    );
    returnButton.props.onClick();
    expect(citationElement.focus).toHaveBeenCalledTimes(1);
    (citations[0] as unknown as { ref?: (element: unknown) => void }).ref?.(null);

    expect(returnButton.props.className).toContain("sourceButton");
    expect(returnButton.props.className).not.toContain("sourceButtonSubtle");
    const [original] = findElements(
      sources[1],
      (element) => element.props["data-testid"] === "inquiry-source-original"
    );
    expect(original.props.className).toContain("sourceButtonSubtle");
    original.props.onClick();
    expect(openExternal).toHaveBeenCalledWith("http://example.org/2");
  });

  it("shows a source excerpt when the hub sends one", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        sources: [
          {
            ...SOURCED_REPLY.sources[0],
            excerpt: "Texto con *latinas* y *españolas*; **fuente**.",
          },
        ],
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    getByTestId(panel.current, "inquiry-sources-toggle").props.onClick();
    const source = getByTestId(panel.current, "inquiry-source");

    expect(textOf(source)).toContain("Texto con latinas y españolas; fuente.");
    const excerpt = getByTestId(source, "inquiry-source-excerpt");
    expect(excerpt.props.className).toContain("sourceExcerpt");
    expect(excerpt.props.className).not.toContain("sourceSmall");
    expect(textOf(excerpt)).toBe("Texto con latinas y españolas; fuente.");
    expect(findElements(excerpt, (element) => element.type === "em").map(textOf)).toEqual([
      "latinas",
      "españolas",
    ]);
    expect(findElements(excerpt, (element) => element.type === "strong").map(textOf)).toEqual([
      "fuente",
    ]);
    const [returnButton] = findElements(
      source,
      (element) => element.props["data-testid"] === "inquiry-source-return"
    );
    returnButton.props.onClick();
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

  it("folds the finished steps into one summary that opens the step lines", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY));
    await ask("¿Por qué?");
    const panel = render();
    const toggle = getByTestId(panel.current, "inquiry-activity-toggle");

    expect(toggle.props["aria-expanded"]).toBe(false);
    expect(textOf(toggle)).toBe("Consultó 2 fuentes · 0,0 s");
    expect(textOf(panel.current)).not.toContain("Actividad (");
    expect(findByTestId(panel.current, "inquiry-activity-line")).toHaveLength(0);

    toggle.props.onClick();
    const lines = findByTestId(panel.current, "inquiry-activity-line");
    expect(getByTestId(panel.current, "inquiry-activity-toggle").props["aria-expanded"]).toBe(true);
    expect(lines.map(textOf)).toEqual([
      "Buscó «palabra» en la RAE · 0,0 s",
      "No se pudo completar: buscar «dato» en la web · 0,0 s",
    ]);
    expect(lines[1].props["data-outcome"]).toBe("error");

    getByTestId(panel.current, "inquiry-activity-toggle").props.onClick();
    expect(findByTestId(panel.current, "inquiry-activity-line")).toHaveLength(0);
  });

  it("opens each step detail with what was really sent or returned", async () => {
    const steps: InquiryStep[] = [
      { kind: "read_card", state: "ok", durationMs: 1400 },
      { kind: "search_web", state: "ok", durationMs: 2200, query: "dato", result: "3 resultados" },
      { kind: "write_answer", state: "ok", durationMs: 400 },
    ];
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Sí [1].",
        sources: [SOURCED_REPLY.sources[0]],
        steps,
        elapsedMs: 3600,
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    const toggle = getByTestId(panel.current, "inquiry-activity-toggle");
    expect(textOf(toggle)).toBe("Consultó 1 fuente · 3,6 s");
    toggle.props.onClick();
    const lines = findByTestId(panel.current, "inquiry-activity-line");

    expect(lines.map(textOf)).toEqual([
      "Leyó la corrección · 1,4 s",
      "Buscó «dato» en la web · 2,2 s",
      "Escribió la respuesta · 0,4 s",
    ]);
    expect(lines[2].type).toBe("div");

    lines[0].props.onClick();
    const openedLine = findByTestId(panel.current, "inquiry-activity-line")[0];
    const chevrons = findElements(
      openedLine,
      (element) =>
        typeof element.props.className === "string" && element.props.className.includes("chevron")
    );
    expect(chevrons).toHaveLength(1);
    expect(chevrons[0].props.className).toContain("chevronOpen");
    const cardDetail = getByTestId(panel.current, "inquiry-step-detail");
    expect(textOf(cardDetail)).toContain("Datos usados");
    expect(textOf(cardDetail)).toContain(
      "Original, propuesta, motivo y texto cercano de esta tarjeta."
    );
    expect(textOf(cardDetail)).not.toContain("texto original");

    const second = findByTestId(panel.current, "inquiry-activity-line")[1];
    second.props.onClick();
    const detailText = findByTestId(panel.current, "inquiry-step-detail").map(textOf).join("\n");
    expect(detailText).toContain("Búsqueda");
    expect(detailText).toContain("dato");
    expect(detailText).toContain("Resultado");
    expect(detailText).toContain("3 resultados");
  });

  it("asks for web permission after the last answer with the globe in Buscar en la web and hides it on No buscar without losing focus or draft", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY);
    await open(inquire);
    await ask("¿Por qué?");
    write(" borrador ");
    const panel = render();
    const prompt = getByTestId(panel.current, "inquiry-web-prompt");

    expect(textOf(prompt)).toContain("¿Quieres que busque en la web?");
    expect(textOf(prompt)).toContain("El permiso vale solo para esta pregunta.");
    expect(textOf(prompt)).not.toContain("Exa");
    const allow = getByTestId(panel.current, "inquiry-allow-web");
    const decline = getByTestId(panel.current, "inquiry-decline-web");
    expect(textOf(allow)).toBe("Buscar en la web");
    expect(findElements(allow, (element) => element.type === GlobeRegular)).toHaveLength(1);
    expect(textOf(decline)).toBe("No buscar");
    expect(allow.type).toBe("button");
    expect(decline.type).toBe("button");

    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(field);
    field.focus.mockClear();
    decline.props.onClick();

    expect(field.focus).toHaveBeenCalledTimes(1);
    expect(inquire).toHaveBeenCalledTimes(1);
    const after = render().current;
    expect(findByTestId(after, "inquiry-web-prompt")).toHaveLength(0);
    expect(textOf(getByTestId(after, "inquiry-web-declined"))).toBe("No se buscó en la web");
    expect(textOf(after)).toContain("De acuerdo. Me quedo con las fuentes de confianza.");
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
    expect(findByTestId(pending, "inquiry-waiting")).toHaveLength(0);
    expect(findByTestId(pending, "inquiry-live-step")).toHaveLength(1);
    expect(getByTestId(pending, "inquiry-question").props).toMatchObject({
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
    expect(findByTestId(done, "inquiry-web-prompt").map(textOf)).toEqual([]);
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

  it("retries a failed web search from its notice with the permission and keeps the draft", async () => {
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

    const notice = getByTestId(failed, "inquiry-notice");
    expect(textOf(notice)).toContain("Selecciona un modelo para las consultas en Stylistic Hub.");
    expect(findByTestId(failed, "inquiry-web-prompt")).toHaveLength(0);
    expect(getByTestId(failed, "inquiry-question").props.value).toBe(" borrador ");
    expect(inquire).toHaveBeenCalledTimes(2);

    getByTestId(failed, "inquiry-retry").props.onClick();
    await flushPromises();
    expect(inquire).toHaveBeenCalledTimes(3);
    expect(inquire.mock.calls[2]).toStrictEqual([
      { threadId: "t", question: "¿Por qué?", allowWeb: true },
    ]);
    expect(findByTestId(render().current, "inquiry-web-allowed")).toHaveLength(1);
  });

  it("leaves a turn without sources or web suggestion with its answer and no activity line", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        threadId: "t",
        answer: "Respuesta <u>literal</u> y [1].",
      })
    );
    await ask("¿Por qué?");
    const tree = render().current;

    expect(answerText(tree)).toBe("Respuesta <u>literal</u> y [1].");
    expect(findByTestId(tree, "inquiry-activity")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-activity-toggle")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-citation")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-sources-toggle")).toHaveLength(0);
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
    const tree = render().current;
    const answer = getByTestId(tree, "inquiry-answer");
    const strongs = findElements(answer, (element) => element.type === "strong");
    const ems = findElements(answer, (element) => element.type === "em");

    expect(answerText(tree)).toBe("Fuerte[1] y énfasis y otra y ambas y más.");
    expect(strongs.map(textOf)).toEqual(["Fuerte", "[1]", "otra", "ambas"]);
    expect(ems.map(textOf)).toEqual(["énfasis", "ambas", "más"]);
    expect(findByTestId(answer, "inquiry-citation")).toHaveLength(1);
  });

  it("keeps executable or unknown tags as visible text without creating elements", async () => {
    const answerTextValue =
      "<img src=x onerror=alert(1)> <b onclick=alert(1)>texto</b> <script>alert(1)</script>";
    await open(vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: answerTextValue }));
    await ask("¿Por qué?");
    const cited = getByTestId(render().current, "inquiry-cited");

    expect(textOf(cited)).toBe(answerTextValue);
    expect(
      findElements(cited, (element) =>
        ["img", "b", "script", "strong", "em"].includes(String(element.type))
      )
    ).toHaveLength(0);
    expect(
      findElements(
        cited,
        (element) =>
          element.props.dangerouslySetInnerHTML !== undefined ||
          element.props.onError !== undefined ||
          element.props.onClick !== undefined
      )
    ).toHaveLength(0);
  });
});
