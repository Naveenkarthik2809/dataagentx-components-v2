"use client";

import { useEffect, useRef, useCallback } from "react";
import { Icon } from "@/components/ui/icon";

interface ConfirmationDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Trap focus & handle Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onCancel]);

  // Auto-focus the cancel button when dialog opens
  useEffect(() => {
    if (open && dialogRef.current) {
      const cancelBtn = dialogRef.current.querySelector<HTMLElement>("[data-cancel]");
      cancelBtn?.focus();
    }
  }, [open]);

  if (!open) return null;

  const iconName = variant === "danger" ? "delete" : variant === "warning" ? "warning" : "info";
  const iconColor =
    variant === "danger"
      ? "text-error"
      : variant === "warning"
        ? "text-warning"
        : "text-primary";
  const confirmBtnClass =
    variant === "danger"
      ? "bg-error text-on-error hover:bg-error/90"
      : variant === "warning"
        ? "bg-warning text-on-warning hover:bg-warning/90"
        : "bg-primary text-on-primary hover:bg-primary/90";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="presentation">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-surface/[var(--glass-bg-opacity)] backdrop-blur-[var(--glass-blur)]"
        onClick={onCancel}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        className="relative z-10 w-full max-w-md bg-surface-container-lowest shadow-brutalist p-6 flex flex-col gap-4"
      >
        {/* Icon + Title */}
        <div className="flex items-center gap-3">
          <Icon name={iconName} size={24} className={iconColor} />
          <h2
            id="confirm-dialog-title"
            className="font-headline text-[length:var(--text-title-md)] uppercase text-on-surface"
          >
            {title}
          </h2>
        </div>

        {/* Message */}
        <p
          id="confirm-dialog-message"
          className="font-body text-[length:var(--text-body-md)] text-on-surface-variant"
        >
          {message}
        </p>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            data-cancel
            onClick={onCancel}
            className="border border-outline-variant px-4 py-2 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface transition-colors hover:bg-surface-container-low"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${confirmBtnClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
