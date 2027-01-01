import * as React from "react";
import { SendRegular, StopFilled } from "@fluentui/react-icons";
import { INQUIRY_CONTINUITY_COPY, inquiryModelGroups } from "@stylistic/core";
import { INQUIRY_COMPOSER_COPY } from "./InquiryComposer.constants";
import { useInquiryComposer } from "./InquiryComposer.hooks";
import type { InquiryComposerProps } from "./InquiryComposer.types";

/** Renders the question field, model selector and send or stop button at the bottom of the pane. */
export function InquiryComposer({
  value,
  canSend,
  pending,
  maxLength,
  models,
  selectedModel,
  onDraftChange,
  onModelChange,
  onModelRef,
  onQuestionKeyDown,
  onQuestionRef,
  onSend,
  onStop,
}: InquiryComposerProps): React.JSX.Element {
  const classes = useInquiryComposer();
  const groups = inquiryModelGroups(models);
  const defaultId = models.find((model) => model.isDefault)?.id;
  const modelValue = selectedModel ?? defaultId ?? models[0]?.id ?? "";
  const isTemporary =
    defaultId !== undefined && selectedModel !== undefined && selectedModel !== defaultId;

  return (
    <div className={classes.composer} data-testid="inquiry-composer">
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
        ref={onQuestionRef}
        value={value}
      />
      <div className={classes.row} data-testid="inquiry-compose-row">
        {models.length > 0 ? (
          <select
            aria-label={INQUIRY_COMPOSER_COPY.model}
            className={classes.select}
            data-testid="inquiry-model"
            onChange={(event) =>
              onModelChange(event.target.value === defaultId ? undefined : event.target.value)
            }
            ref={onModelRef}
            value={modelValue}
          >
            {groups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : null}
        {pending ? (
          <button
            aria-label={INQUIRY_CONTINUITY_COPY.stop}
            className={classes.stop}
            data-testid="inquiry-stop"
            onClick={onStop}
            title={INQUIRY_CONTINUITY_COPY.stop}
            type="button"
          >
            <StopFilled className={classes.icon} aria-hidden="true" />
          </button>
        ) : (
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
        )}
      </div>
      {isTemporary ? (
        <div className={classes.scope} data-testid="inquiry-model-scope">
          <span className={classes.scopeText}>{INQUIRY_CONTINUITY_COPY.modelScope}</span>
          <button
            className={classes.link}
            data-testid="inquiry-model-back"
            onClick={() => onModelChange(undefined)}
            type="button"
          >
            {INQUIRY_CONTINUITY_COPY.modelBack}
          </button>
        </div>
      ) : null}
    </div>
  );
}
