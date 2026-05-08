"use client";

import { useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";

// ── Props ───────────────────────────────────────────────────────────────────

interface FolderContextMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
  onCreateFolder: () => void;
  onCreateFile: () => void;
  onDeleteFolder: () => void;
  onRename: () => void;
}

// ── Menu Item Definition ────────────────────────────────────────────────────

interface MenuItem {
  label: string;
  icon: string;
  action: () => void;
  danger?: boolean;
}

// ── FolderContextMenu Component ─────────────────────────────────────────────

export function FolderContextMenu({
  position,
  onClose,
  onCreateFolder,
  onCreateFile,
  onDeleteFolder,
  onRename,
}: FolderContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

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
      label: "Create Folder",
      icon: "create_new_folder",
      action: () => {
        onCreateFolder();
        onClose();
      },
    },
    {
      label: "Create File",
      icon: "note_add",
      action: () => {
        onCreateFile();
        onClose();
      },
    },
    {
      label: "Rename",
      icon: "edit",
      action: () => {
        onRename();
        onClose();
      },
    },
    {
      label: "Delete Folder",
      icon: "delete",
      action: () => {
        onDeleteFolder();
        onClose();
      },
      danger: true,
    },
  ];

  // ── Render via portal ───────────────────────────────────────────────────

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Folder context menu"
      style={{
        position: "absolute",
        top: position.y,
        left: position.x,
        zIndex: 9999,
      }}
      className="folder-context-menu"
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          className={`folder-context-menu-item${item.danger ? " folder-context-menu-item--danger" : ""}`}
          onClick={item.action}
        >
          <Icon
            name={item.icon}
            size={16}
            className={`flex-shrink-0 ${item.danger ? "text-error" : "text-on-surface-variant"}`}
          />
          <span className="flex-1">{item.label}</span>
        </button>
      ))}

      {/* Inline styles using Stitch design tokens */}
      <style jsx>{`
        .folder-context-menu {
          background: var(--color-surface-container-lowest);
          border: 1px solid var(--color-outline-variant);
          border-radius: 0px;
          box-shadow: var(--shadow-brutalist-soft);
          padding: 4px 0;
          min-width: 180px;
          font-family: var(--font-body);
          overflow: hidden;
        }

        .folder-context-menu-item {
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

        .folder-context-menu-item:hover {
          background: var(--color-surface-container-low);
        }

        .folder-context-menu-item:focus-visible {
          outline: 2px solid var(--color-primary);
          outline-offset: -2px;
        }

        .folder-context-menu-item--danger {
          color: var(--color-error);
        }

        .folder-context-menu-item--danger:hover {
          background: var(--color-error-container);
        }
      `}</style>
    </div>,
    document.body,
  );
}
