"use client";

import { Toaster } from "sonner";

/**
 * Toast provider with brutalist styling.
 *
 * Wraps Sonner's `<Toaster>` with token-based radius and shadow.
 * Supports success, error, warning, info, and loading toast types.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only" id="toast-live-region" />
      <Toaster
        position="bottom-right"
        toastOptions={{
          unstyled: false,
          classNames: {
            toast:
              "bg-surface-container-lowest text-on-surface border border-outline-variant rounded-none shadow-brutalist font-body",
            title: "font-label text-sm uppercase tracking-wide",
            description: "text-on-surface-variant text-sm",
            success: "border-l-4 border-l-tertiary",
            error: "border-l-4 border-l-error",
            warning: "border-l-4 border-l-tertiary-container",
            info: "border-l-4 border-l-primary",
            loading: "border-l-4 border-l-secondary",
          },
        }}
      />
    </>
  );
}
