import * as React from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
} from "@fluentui/react-components";
import { CLOSE_REVIEW_COPY } from "@stylistic/design";
import type { CloseReviewDialogProps } from "./CloseReviewDialog.types";

/** Renders the primary "Cerrar revisión" button and the modal that asks before closing. */
export function CloseReviewDialog({ onConfirm }: CloseReviewDialogProps): React.JSX.Element {
  return (
    <Dialog modalType="modal">
      <DialogTrigger disableButtonEnhancement>
        <Button appearance="primary" data-testid="close-review-button" size="small" type="button">
          {CLOSE_REVIEW_COPY.label}
        </Button>
      </DialogTrigger>
      <DialogSurface data-testid="close-review-dialog">
        <DialogBody>
          <DialogTitle>{CLOSE_REVIEW_COPY.title}</DialogTitle>
          <DialogContent>
            <p>{CLOSE_REVIEW_COPY.erases}</p>
            <p>{CLOSE_REVIEW_COPY.keeps}</p>
          </DialogContent>
          <DialogActions>
            <DialogTrigger action="close" disableButtonEnhancement>
              <Button appearance="secondary" data-testid="close-review-cancel" type="button">
                {CLOSE_REVIEW_COPY.cancel}
              </Button>
            </DialogTrigger>
            <DialogTrigger action="close" disableButtonEnhancement>
              <Button
                appearance="primary"
                data-testid="close-review-confirm"
                onClick={onConfirm}
                type="button"
              >
                {CLOSE_REVIEW_COPY.label}
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
