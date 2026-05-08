"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import type { SupportedLanguage } from "@/lib/pipeline-workspace/file-sync-types";

// ── Props ───────────────────────────────────────────────────────────────────

interface FileContextMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
  onChangeFormat: (format: SupportedLanguage) => void;
}

// ── Menu Item Definition ────────────────────────────────────────────────────

interface MenuItem {
  label: string;
  icon: string;
  action: () => void;
  danger?: boolean;
  hasSubmenu?: boolean;
}

// ── Format Options ──────────────────────────────────────────────────────────

const FORMAT_OPTIONS: { label: string; value: SupportedLanguage }[] = [
  { label: "SQL", value: "sql" },
  { label: "Python", value: "python" },
  { label: "YAML", value: "yaml" },
  { label: "JSON", value: "json" },
  { label: "SnowSQL", value: "snowsql" },
];

// ── FileContextMenu Component ───────────────────────────────────────────────

export function FileContextMenu({
  position,
  onClose,
  onRename,
  onDelete,
  onChangeFormat,
}: FileContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [showFormatSubmenu, setShowFormatSubmenu] = useState(false);

  // ── Close on click outside ──────────────────────────────────────────────

  const handleClickOutside = useCallback(
    (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    },
    [onClose],
  );

  // ── Close on Escape key ─────────────────────────────────────────────────

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    },
    [onClose],
  );

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClickOutside, handleKeyDown]);

  // ── Menu items ──────────────────────────────────────────────────────────

  const items: MenuItem[] = [
    {
      label: "Rename",
      icon: "edit",
      action: () => {
        onRename();
        onClose();
      },
    },
    {
      label: "Delete",
      icon: "delete",
      action: () => {
        onDelete();
        onClose();
      },
      danger: true,
    },
    {
      label: "Change File Format",
      icon: "swap_horiz",
      action: () => {
        setShowFormatSubmenu((prev) => !prev);
      },
      hasSubmenu: true,
    },
  ];

  // ── Render via portal ───────────────────────────────────────────────────

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="File context menu"
      style={{
        position: "absolute",
        top: position.y,
        left: position.x,
        zIndex: 9999,
      }}
      className="file-context-menu"
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          className={`file-context-menu-item${item.danger ? " file-context-menu-item--danger" : ""}`}
          onClick={item.action}
        >
          <Icon
            name={item.icon}
            size={16}
            className={`flex-shrink-0 ${item.danger ? "text-error" : "text-on-surface-variant"}`}
          />
          <span className="flex-1">{item.label}</span>
          {item.hasSubmenu && (
            <Icon
              name="chevron_right"
              size={14}
              className="flex-shrink-0 text-on-surface-variant"
            />
          )}
        </button>
      ))}

      {/* Format submenu */}
      {showFormatSubmenu && (
        <div className="file-context-submenu" role="menu" aria-label="File format options">
          {FORMAT_OPTIONS.map((option) => (
            <button
              key={option.value}
              role="menuitem"
              className="file-context-menu-item"
              onClick={() => {
                onChangeFormat(option.value);
                onClose();
              }}
            >
              <span className="flex-1">{option.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Inline styles using Stitch design tokens */}
      <style jsx>{`
        .file-context-menu {
          background: var(--color-surface-container-lowest);
          border: 1px solid var(--color-outline-variant);
          border-radius: 0px;
          box-shadow: var(--shadow-brutalist-soft);
          padding: 4px 0;
          min-width: 180px;
          font-family: var(--font-body);
          overflow: hidden;
        }

        .file-context-menu-item {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 8px 12px;
          border: none;
          background: transparent;
          cursor: pointer;
          font-size: var(--text-label-md);
          font-family: var(--font-body);
          color: var(--color-on-surface);
          text-align: left;
          transition: background 0.1s ease;
        }

        .file-context-menu-item:hover {
          background: var(--color-surface-container-low);
        }

        .file-context-menu-item:focus-visible {
          outline: 2px solid var(--color-primary);
          outline-offset: -2px;
        }

        .file-context-menu-item--danger {
          color: var(--color-error);
        }

        .file-context-menu-item--danger:hover {
          background: var(--color-error-container);
        }

        .file-context-submenu {
          border-top: 1px solid var(--color-outline-variant);
          padding: 4px 0;
          margin-top: 2px;
        }
      `}</style>
    </div>,
    document.body,
  );
}
