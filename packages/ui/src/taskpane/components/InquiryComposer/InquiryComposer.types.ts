import type * as React from "react";
import type { InquiryModelOption } from "@stylistic/core";
import type { ClassSlots } from "../../ClassSlots";

/** Griffel class slots consumed by the question composer. */
export type InquiryComposerClasses = ClassSlots<
  | "composer"
  | "srOnly"
  | "textarea"
  | "row"
  | "select"
  | "send"
  | "stop"
  | "scope"
  | "scopeText"
  | "link"
  | "icon"
>;

/** Props of the question field, model selector and send button at the bottom of the pane. */
export type InquiryComposerProps = Readonly<{
  value: string;
  canSend: boolean;
  pending: boolean;
  maxLength: number;
  models: readonly InquiryModelOption[];
  selectedModel: string | undefined;
  onDraftChange: (draft: string) => void;
  onModelChange: (model: string | undefined) => void;
  onModelRef?: (element: HTMLSelectElement | null) => void;
  onQuestionKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onQuestionRef: (element: HTMLTextAreaElement | null) => void;
  onSend: () => void;
  onStop: () => void;
}>;
