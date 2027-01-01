import { create } from "zustand";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import type { ResultsPanelSession, ResultsPanelState } from "./ResultsPanelStore.types";

/** Initial hidden state for the taskpane results panel store. */
export const INITIAL_RESULTS_PANEL_STATE: ResultsPanelState = {
  canInquire: false,
  canUpdate: false,
  cards: [],
  filterPanelOpen: false,
  filterSelection: NO_RESULTS_FILTER,
  summaryText: "",
  visible: false,
};

/** How long a toast stays on screen before it disappears by itself. */
export const RESULTS_PANEL_TOAST_DURATION_MS = 6000;

/** How long the summary strip stays on screen before it starts to fold away. */
export const RESULTS_PANEL_STRIP_VISIBLE_MS = 5000;

/** How long the summary strip takes to fold away; it is removed after that. */
export const RESULTS_PANEL_STRIP_FOLD_MS = 500;

/** How long to wait before asking the hub again when it had no answer. */
export const RESULTS_PANEL_INQUIRY_RETRY_MS = 5000;

/** Zustand store holding the reactive results-panel state. */
export const useResultsPanelStore = create<ResultsPanelState>()(() => INITIAL_RESULTS_PANEL_STATE);

/** Mutable bookkeeping the panel actions share: current context, toast and strip timers and counters. */
export const RESULTS_PANEL_SESSION: ResultsPanelSession = {
  context: { inquiries: new Map(), isSelection: false },
  toastTimer: undefined,
  toastCounter: 0,
  stripTimer: undefined,
  stripCounter: 0,
  inquiryRetryTimer: undefined,
};

/** What the shared card says while changing a pending proposal. */
export const SUGGESTION_UPDATE_COPY = {
  saved: "Propuesta guardada. La sugerencia sigue pendiente.",
  restored: "Propuesta inicial restaurada. La sugerencia sigue pendiente.",
  cancelled: "Edición cancelada. Se conserva la propuesta anterior.",
  failed: "No se pudo cambiar la propuesta. La sugerencia sigue como estaba.",
  blank: "Escribe un texto para poder guardarlo.",
  initialPrefix: "Propuesta inicial: ",
  edit: "Editar",
  editAriaLabel: "Editar propuesta",
  fieldLabel: "Tu propuesta",
  save: "Guardar propuesta",
  cancel: "Cancelar",
  restore: "Restaurar",
  restoreAriaLabel: "Restaurar propuesta inicial",
  removal: "Eliminar este texto",
};
