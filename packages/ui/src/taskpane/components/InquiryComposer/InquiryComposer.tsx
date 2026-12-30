import * as React from "react";
import { SendRegular } from "@fluentui/react-icons";
import { INQUIRY_COMPOSER_COPY } from "./InquiryComposer.constants";
import { useInquiryComposer } from "./InquiryComposer.hooks";
import type { InquiryComposerProps } from "./InquiryComposer.types";

/** Renders the question field, model selector and send button at the bottom of the pane. */
export function InquiryComposer({
  value,
  error,
  canSend,
  readOnly,
  maxLength,
  models,
  selectedModel,
  onDraftChange,
  onModelChange,
  onQuestionKeyDown,
  onQuestionRef,
  onSend,
}: InquiryComposerProps): React.JSX.Element {
  const classes = useInquiryComposer();
  const modelValue = selectedModel ?? models[0]?.id ?? "";

  return (
    <div className={classes.composer} data-testid="inquiry-composer">
      {error ? (
        <p aria-live="off" className={classes.error} data-testid="inquiry-error" role="alert">
          {error}
        </p>
      ) : null}
      <label className={classes.srOnly} htmlFor="inquiry-question">
        {INQUIRY_COMPOSER_COPY.question}
      </label>
      <textarea
        className={classes.textarea}
        data-testid="inquiry-question"
        id="inquiry-question"
        maxLength={maxLength}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={onQuestionKeyDown}
        placeholder={INQUIRY_COMPOSER_COPY.question}
        readOnly={readOnly}
        ref={onQuestionRef}
        value={value}
      />
      <div className={classes.row} data-testid="inquiry-compose-row">
        {models.length > 0 ? (
          <select
            aria-label={INQUIRY_COMPOSER_COPY.model}
            className={classes.select}
            data-testid="inquiry-model"
            onChange={(event) => onModelChange(event.target.value || undefined)}
            value={modelValue}
          >
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.isDefault ? `${model.name} (habitual)` : model.name}
              </option>
            ))}
          </select>
        ) : null}
        <button
          aria-label={INQUIRY_COMPOSER_COPY.send}
          className={classes.send}
          data-testid="inquiry-send"
          disabled={!canSend}
          onClick={onSend}
          type="button"
        >
          <SendRegular className={classes.icon} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
