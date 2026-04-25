"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./icon";

export interface OverlayPanelProps {
  open: boolean;
  onClose: () => void;
  backLabel: string;
  children: React.ReactNode;
}

export function OverlayPanel({
  open,
  onClose,
  backLabel,
  children,
}: OverlayPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Save focus on open, restore on unmount/close; focus trap + Escape handler
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement;
    backBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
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
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="fixed inset-0 z-40 flex flex-col"
      role="dialog"
      aria-modal="true"
    >
      {/* Solid backdrop with subtle glassmorphism blur on edges */}
      <div
        className="absolute inset-0 bg-surface backdrop-blur-[var(--glass-blur)]"
        aria-hidden="true"
      />

      {/* Back button */}
      <div className="relative z-10 p-4">
        <button
          ref={backBtnRef}
          type="button"
          onClick={onClose}
          className="flex items-center gap-2 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface transition-colors hover:text-primary"
        >
          <Icon name="arrow_back" size={20} />
          {backLabel}
        </button>
      </div>

      {/* Scrollable content area */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 pb-4">
        {children}
      </div>
    </div>
  );
}
