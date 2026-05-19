"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon: string;
  iconColor?: string;
  maxWidth?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Shared modal shell for all pipeline workspace modals.
 * Renders via createPortal at document.body to escape any parent
 * stacking context created by overflow-hidden or transforms.
 */
export function WorkspaceModal({
  open,
  onClose,
  title,
  icon,
  iconColor = "text-primary",
  maxWidth = "max-w-xl",
  children,
  footer,
}: WorkspaceModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />

      <div
        className={`relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full ${maxWidth} max-h-[80vh] flex flex-col`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Icon name={icon} size={20} className={iconColor} />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-surface-container-high transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Body */}
        {children}

        {/* Footer */}
        {footer && (
          <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Reusable cancel button for modal footers */
export function ModalCancelButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
    >
      Cancel
    </button>
  );
}

/** Reusable primary action button for modal footers */
export function ModalPrimaryButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
    >
      {children}
    </button>
  );
}
