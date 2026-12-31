import { describe, expect, it, vi } from "vitest";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";

vi.mock("../ResultSuggestionCard.styles", async () => {
  const { styleSlots } = await import("../../../__tests__/StyleSlotsTestHelper");
  return { useResultSuggestionCardStyles: () => styleSlots() };
});

import type { ResultsPanelCardState } from "../../../ResultsPanelStore";
import { ResultSuggestionCard } from "../ResultSuggestionCard";
import { InquiryEntry, type InquiryEntryActions } from "../../InquiryEntry";

/** Builds a pending, track-change card; any field can be overridden. */
function makeCard(overrides: Partial<ResultsPanelCardState> = {}): ResultsPanelCardState {
  return {
    cardGroup: "active",
    feedbackComment: "",
    feedbackOpen: false,
    hideActions: false,
    isFailed: false,
    isNotFoundFailure: false,
    isResolving: false,
    state: "pending",
    suggestion: {
      id: "s1",
      context: "contexto",
      anchor: "de",
      suggestedText: "a",
      justification: "Régimen preposicional.",
      category: "gramática",
      severity: "high",
      type: "track-change",
    },
    ...overrides,
  };
}

/** Renders the card with spy callbacks and returns the tree and the spies. */
function render(card: ResultsPanelCardState, inquiry?: InquiryEntryActions) {
  const handlers = {
    onAccept: vi.fn().mockResolvedValue(undefined),
    onDiscard: vi.fn(),
    onFeedbackCommentChange: vi.fn(),
    onNavigate: vi.fn().mockResolvedValue(undefined),
    onReject: vi.fn().mockResolvedValue(undefined),
    onToggleFeedback: vi.fn(),
  };
  const view = ResultSuggestionCard({ card, inquiry, ...handlers }) as AnyElement;
  return { view, ...handlers };
}

/** Finds the button of the card carrying the given `data-action`. */
function action(view: AnyElement, name: string): AnyElement {
  const [button] = findElements(view, (element) => element.props["data-action"] === name);
  return button;
}

describe("ResultSuggestionCard", () => {
  it("describes a pending suggestion: category, severity, diff and the justification", () => {
    const { view } = render(makeCard());
    expect(view.props["data-card-state"]).toBe("pending");
    expect(view.props["data-category-accent"]).toBe("grammar");
    expect(view.props["data-severity"]).toBe("high");
    expect(view.props["data-suggestion-id"]).toBe("s1");
    expect(getByTestId(view, "card-category-pill").props.children).toBe("gramática");
    expect(getByTestId(view, "card-severity-indicator").props["aria-label"]).toBe("Severidad alta");
    expect(getByTestId(view, "card-diff")).toBeDefined();
    expect(findByTestId(view, "card-comment-badge")).toHaveLength(0);
    expect(findByTestId(view, "card-status-icon-pending")).toHaveLength(0);
  });

  it("navigates to the suggestion when its text area is clicked", () => {
    const { view, onNavigate } = render(makeCard());
    const [area] = findElements(
      view,
      (element) => element.props["aria-label"] === "Ir a la sugerencia en el documento"
    );

    area.props.onClick();

    expect(onNavigate).toHaveBeenCalledWith("s1");
  });

  it("accepts, rejects and toggles the feedback of a pending card", () => {
    const { view, onAccept, onReject, onToggleFeedback } = render(makeCard());

    action(view, "accept").props.onClick();
    action(view, "reject").props.onClick();
    getByTestId(view, "card-feedback-toggle").props.onClick();

    expect(action(view, "accept").props["aria-label"]).toBe("Aceptar sugerencia");
    expect(action(view, "reject").props["aria-label"]).toBe("Rechazar sugerencia");
    expect(onAccept).toHaveBeenCalledWith("s1");
    expect(onReject).toHaveBeenCalledWith("s1");
    expect(onToggleFeedback).toHaveBeenCalledWith("s1");
  });

  it("disables accept and reject while Word resolves the card", () => {
    const { view } = render(makeCard({ isResolving: true }));

    expect(action(view, "accept").props.disabled).toBe(true);
    expect(action(view, "reject").props.disabled).toBe(true);
    expect(findByTestId(view, "card-confirming")).toHaveLength(0);
  });

  it("opens the feedback textarea and reports what the author writes", () => {
    const { view, onFeedbackCommentChange } = render(
      makeCard({ feedbackOpen: true, feedbackComment: "Ya" })
    );
    const textarea = getByTestId(view, "card-feedback-textarea");

    textarea.props.onChange({}, { value: "Ya lo vi" });

    expect(textarea.props.value).toBe("Ya");
    expect(getByTestId(view, "card-feedback-toggle").props["aria-label"]).toBe("Cerrar feedback");
    expect(onFeedbackCommentChange).toHaveBeenCalledWith("s1", "Ya lo vi");
  });

  it("offers the inquiry only to a card that waits, and only when the hub takes questions", () => {
    const inquiry = { onOpen: vi.fn(), onReturned: vi.fn() };
    const entriesOf = (view: AnyElement) =>
      findElements(view, (element) => element.type === InquiryEntry);

    expect(entriesOf(render(makeCard(), inquiry).view)[0].props).toEqual({
      cardId: "s1",
      ...inquiry,
    });
    expect(entriesOf(render(makeCard()).view)).toHaveLength(0);
    expect(entriesOf(render(makeCard({ hideActions: true }), inquiry).view)).toHaveLength(0);
  });

  it("keeps the feedback field in its place when the inquiry entry appears late", () => {
    const card = makeCard({ feedbackOpen: true, feedbackComment: "A medias" });
    const placeOf = (view: AnyElement) => {
      const [footer] = findElements(view, (element) => element.props.className === "footer");
      return footer.props.children.findIndex(
        (child: AnyElement | null) => child?.props["data-testid"] === "card-feedback-textarea"
      );
    };
    const late = render(card, { onOpen: vi.fn(), onReturned: vi.fn() }).view;

    expect(placeOf(late)).toBe(placeOf(render(card).view));
    expect(getByTestId(late, "card-feedback-textarea").props.value).toBe("A medias");
  });

  it("keeps the feedback closed by default", () => {
    const { view } = render(makeCard());

    expect(findByTestId(view, "card-feedback-textarea")).toHaveLength(0);
    expect(getByTestId(view, "card-feedback-toggle").props["aria-label"]).toBe("Dejar feedback");
  });

  it("presents a comment-only suggestion as a comment without a diff", () => {
    const base = makeCard();
    const { view } = render(makeCard({ suggestion: { ...base.suggestion, type: "comment-only" } }));

    expect(getByTestId(view, "card-comment-badge")).toBeDefined();
    expect(findByTestId(view, "card-diff")).toHaveLength(0);
    expect(action(view, "accept").props.children).toBe("Entendido");
    expect(action(view, "reject").props.children).toBe("Ignorar");
    expect(action(view, "accept").props["aria-label"]).toBe("Marcar comentario como entendido");
    expect(action(view, "reject").props["aria-label"]).toBe("Ignorar comentario");
  });

  it("marks a settled card with its status icon and hides its actions", () => {
    const { view } = render(makeCard({ state: "accepted", hideActions: true }));

    expect(getByTestId(view, "card-status-icon-accepted").props["aria-label"]).toBe(
      "Sugerencia aceptada"
    );
    expect(
      findElements(view, (element) => element.props["data-action"] !== undefined)
    ).toHaveLength(0);
  });

  it("shows a confirming spinner instead of actions while a hidden-action card resolves", () => {
    const { view } = render(makeCard({ isResolving: true, hideActions: true }));

    expect(getByTestId(view, "card-confirming")).toBeDefined();
    expect(action(view, "accept")).toBeUndefined();
  });

  it("shows navigation and resolution notes when present", () => {
    const { view } = render(
      makeCard({ navigationNote: "No se pudo ir.", resolutionNote: "Revisa en Word." })
    );
    const notes = findElements(view, (element) => element.props.className === "note").map(
      (note) => note.props.children
    );

    expect(notes).toEqual(["No se pudo ir.", "Revisa en Word."]);
  });

  it("explains a not-found suggestion and offers to discard it", () => {
    const base = makeCard();
    const failure = { suggestion: base.suggestion, reason: "not-found" as const, message: "x" };
    const { view, onDiscard } = render(
      makeCard({
        failure,
        isFailed: true,
        isNotFoundFailure: true,
        hideActions: true,
        cardGroup: "failed",
      })
    );
    const [label] = findElements(view, (element) => element.props.className === "failureLabel");

    expect(label.props.children).toBe('No encontrado: "de"');
    expect(
      findElements(view, (element) => element.props.className === "failureDetail")
    ).toHaveLength(0);
    expect(findByTestId(view, "card-severity-indicator")).toHaveLength(0);
    expect(getByTestId(view, "card-status-icon-not-found")).toBeDefined();

    action(view, "discard").props.onClick();

    expect(onDiscard).toHaveBeenCalledWith("s1");
  });

  it("explains a suggestion that could not be applied, with the reason", () => {
    const base = makeCard();
    const failure = {
      suggestion: base.suggestion,
      reason: "command-error" as const,
      message: "Word rechazó el cambio",
    };
    const { view } = render(
      makeCard({ failure, isFailed: true, hideActions: true, cardGroup: "failed" })
    );
    const [label] = findElements(view, (element) => element.props.className === "failureLabel");
    const [detail] = findElements(view, (element) => element.props.className === "failureDetail");

    expect(label.props.children).toBe('No se pudo aplicar: "de"');
    expect(detail.props.children).toEqual(expect.any(String));
    expect(getByTestId(view, "card-status-icon-failed")).toBeDefined();
  });
});

describe("ResultSuggestionCard proposal updates", () => {
  const baseHandlers = () => ({
    onAccept: vi.fn().mockResolvedValue(undefined),
    onDiscard: vi.fn(),
    onFeedbackCommentChange: vi.fn(),
    onNavigate: vi.fn().mockResolvedValue(undefined),
    onReject: vi.fn().mockResolvedValue(undefined),
    onToggleFeedback: vi.fn(),
  });
  const updateActions = () => ({
    onCancel: vi.fn(),
    onEdit: vi.fn(),
    onRestore: vi.fn(),
    onSave: vi.fn(),
    onTextChange: vi.fn(),
  });
  const withUpdate = (card: ResultsPanelCardState, inquiry?: InquiryEntryActions) => {
    const update = updateActions();
    const view = ResultSuggestionCard({
      card,
      inquiry,
      update,
      ...baseHandlers(),
    } as never) as AnyElement;
    return { view, update };
  };

  it("shows Editar only on a placed pending track-change when the host can update", () => {
    const update = updateActions();
    const tree = (card: ResultsPanelCardState) =>
      ResultSuggestionCard({ card, update, ...baseHandlers() } as never) as AnyElement;
    const editable = tree(makeCard());
    expect(action(editable, "edit").props.children).toBe("Editar");

    const base = makeCard();
    for (const card of [
      makeCard({ suggestion: { ...base.suggestion, type: "comment-only" } }),
      makeCard({ hideActions: true }),
      makeCard({ isFailed: true }),
    ]) {
      expect(
        findElements(tree(card), (element) => element.props["data-action"] === "edit")
      ).toHaveLength(0);
    }
    expect(
      findElements(
        ResultSuggestionCard({ card: base, ...baseHandlers() } as never),
        (element) => element.props["data-action"] === "edit"
      )
    ).toHaveLength(0);
  });

  it("opens the field hiding the other actions and reports edits, save, cancel, restore, messages and announcements", () => {
    const card = makeCard({
      editOpen: true,
      editText: "turquesa",
      initialText: "celeste",
      updateProblem: "conflict",
      updateAnnouncement: "Propuesta guardada. La sugerencia sigue pendiente.",
    });
    const { view, update } = withUpdate(card);
    for (const name of ["accept", "reject", "edit", "inquire"])
      expect(action(view, name)).toBeUndefined();
    expect(findByTestId(view, "card-feedback-toggle")).toHaveLength(0);

    const textarea = getByTestId(view, "card-edit-textarea");
    const label = findElements(view, (element) => element.type === "label")[0];
    expect(textOf(label)).toBe("Tu propuesta");
    expect(label.props.htmlFor).toBe(textarea.props.id);
    expect(textarea.props).toMatchObject({ rows: 2, value: "turquesa" });
    expect(
      findElements(
        getByTestId(view, "card-edit-field"),
        (element) => element.props.className === "editActions"
      )
    ).toHaveLength(1);
    expect(getByTestId(view, "card-cancel-edit").props.className).toContain("cancelButton");
    textarea.props.onChange({ target: { value: "nueva" } });
    expect(update.onTextChange).toHaveBeenCalledWith("s1", "nueva");

    const save = getByTestId(view, "card-save-proposal");
    expect(save.props).toMatchObject({
      appearance: "primary",
      disabled: false,
      type: "button",
      children: "Guardar propuesta",
    });
    save.props.onClick();
    expect(update.onSave).toHaveBeenCalledWith("s1");
    getByTestId(view, "card-cancel-edit").props.onClick();
    expect(update.onCancel).toHaveBeenCalledWith("s1");
    expect(findByTestId(view, "card-initial-text")).toHaveLength(0);
    expect(findByTestId(view, "card-restore-proposal")).toHaveLength(0);
    expect(textOf(getByTestId(view, "card-update-problem"))).toBe(
      "El texto cambió en el documento. No se modificó nada."
    );
    const status = getByTestId(view, "card-announcement");
    expect(status.props).toMatchObject({ "aria-live": "polite", role: "status" });
    expect(textOf(status)).toBe("Propuesta guardada. La sugerencia sigue pendiente.");
  });

  it("disables a blank text with its message and explains a failed update", () => {
    const { view } = withUpdate(
      makeCard({ editOpen: true, editText: "   ", updateProblem: "failed" })
    );
    expect(getByTestId(view, "card-save-proposal").props.disabled).toBe(true);
    expect(textOf(getByTestId(view, "card-edit-blank"))).toBe(
      "Escribe un texto para poder guardarlo."
    );
    expect(textOf(getByTestId(view, "card-update-problem"))).toBe(
      "No se pudo cambiar la propuesta. La sugerencia sigue como estaba."
    );
  });

  it("shows the initial proposal and restore only when it differs, and places the focus on the field and back on Editar", () => {
    const base = makeCard();
    expect(findByTestId(withUpdate(base).view, "card-initial-text")).toHaveLength(0);
    expect(
      findByTestId(
        withUpdate(
          makeCard({ initialText: "a", suggestion: { ...base.suggestion, suggestedText: "a" } })
        ).view,
        "card-initial-text"
      )
    ).toHaveLength(0);
    const closed = withUpdate(makeCard({ initialText: "celeste" }));
    expect(textOf(getByTestId(closed.view, "card-initial-text"))).toBe(
      "Propuesta inicial: celeste"
    );
    const restore = getByTestId(closed.view, "card-restore-proposal");
    expect(restore.props["aria-label"]).toBe("Restaurar propuesta inicial");
    expect(textOf(restore)).toBe("Restaurar");
    restore.props.onClick();
    expect(closed.update.onRestore).toHaveBeenCalledWith("s1");

    const field = { focus: vi.fn(), setSelectionRange: vi.fn(), value: "turquesa" };
    (
      getByTestId(
        withUpdate(makeCard({ editOpen: true, editText: "turquesa" })).view,
        "card-edit-textarea"
      ) as unknown as { ref: (element: unknown) => void }
    ).ref(field);
    expect(field.focus).toHaveBeenCalledTimes(1);
    expect(field.setSelectionRange).toHaveBeenCalledWith(8, 8);

    const button = { focus: vi.fn() };
    (
      action(withUpdate(makeCard({ editFocus: 1 })).view, "edit") as unknown as {
        ref: (element: unknown) => void;
      }
    ).ref(button);
    expect(button.focus).toHaveBeenCalledTimes(1);
  });
  it("orders a normal card: category, original, proposal, changed, reason, actions and more row", () => {
    const { view } = withUpdate(makeCard({ initialText: "celeste" }));
    const order = findElements(view, () => true);
    const indexOf = (value: AnyElement) => order.indexOf(value);
    const category = getByTestId(view, "card-category-pill");
    const diff = getByTestId(view, "card-diff");
    const initial = getByTestId(view, "card-initial-text");
    const reason = findElements(
      view,
      (element) => element.props.className === "justification"
    )[0] as AnyElement;
    const accept = action(view, "accept");
    const edit = action(view, "edit");
    expect(indexOf(category)).toBeLessThan(indexOf(diff));
    expect(indexOf(diff)).toBeLessThan(indexOf(initial));
    expect(indexOf(initial)).toBeLessThan(indexOf(reason));
    expect(indexOf(reason)).toBeLessThan(indexOf(accept));
    expect(indexOf(accept)).toBeLessThan(indexOf(edit));
  });

  it("orders an editing card: category, original, field, reason, with no proposal or other actions", () => {
    const { view } = withUpdate(makeCard({ editOpen: true, editText: "turquesa" }));
    const order = findElements(view, () => true);
    const indexOf = (value: AnyElement) => order.indexOf(value);
    const category = getByTestId(view, "card-category-pill");
    const original = findElements(
      view,
      (element) => element.props.className === "original"
    )[0] as AnyElement;
    const field = getByTestId(view, "card-edit-field");
    const reason = findElements(
      view,
      (element) => element.props.className === "justification"
    )[0] as AnyElement;
    expect(indexOf(category)).toBeLessThan(indexOf(original));
    expect(indexOf(original)).toBeLessThan(indexOf(field));
    expect(indexOf(field)).toBeLessThan(indexOf(reason));
    expect(textOf(getByTestId(view, "card-diff"))).not.toContain("texto sugerido");
    for (const name of ["accept", "reject", "edit"]) expect(action(view, name)).toBeUndefined();
  });
});

/** The visible text of an element tree. */
function textOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (value && typeof value === "object" && "props" in value)
    return textOf((value as AnyElement).props.children);
  return "";
}
