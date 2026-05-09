"use client";

import { useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Menu Item Definition ────────────────────────────────────────────────────

interface MenuItem {
  label: string;
  icon: string;
  action: () => void;
  danger?: boolean;
}

// ── Context Menu Component ──────────────────────────────────────────────────

export function ContextMenu() {
  const contextMenu = useWorkspaceStore((s) => s.contextMenu);
  const closeContextMenu = useWorkspaceStore((s) => s.closeContextMenu);
  const toggleInspector = useWorkspaceStore((s) => s.toggleInspector);
  const duplicateNode = useWorkspaceStore((s) => s.duplicateNode);
  const removeNode = useWorkspaceStore((s) => s.removeNode);
  const disconnectAllFromNode = useWorkspaceStore((s) => s.disconnectAllFromNode);
  const selectAllNodes = useWorkspaceStore((s) => s.selectAllNodes);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const resetView = useWorkspaceStore((s) => s.resetView);

  const menuRef = useRef<HTMLDivElement>(null);

  // ── Close on click outside ──────────────────────────────────────────────

  const handleClickOutside = useCallback(
    (e: MouseEvent | globalThis.MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeContextMenu();
      }
    },
    [closeContextMenu],
  );

  // ── Close on Escape key ─────────────────────────────────────────────────

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeContextMenu();
      }
    },
    [closeContextMenu],
  );

  useEffect(() => {
    if (!contextMenu) return;

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu, handleClickOutside, handleKeyDown]);

  // ── Don't render if no context menu ─────────────────────────────────────

  if (!contextMenu) return null;

  // ── Build menu items based on type ──────────────────────────────────────

  const nodeMenuItems: MenuItem[] = contextMenu.nodeId
    ? [
        {
          label: "Configure",
          icon: "⚙️",
          action: () => {
            toggleInspector(contextMenu.nodeId);
            closeContextMenu();
          },
        },
        {
          label: "Duplicate",
          icon: "📋",
          action: () => {
            duplicateNode(contextMenu.nodeId!);
            closeContextMenu();
          },
        },
        {
          label: "Delete",
          icon: "🗑️",
          action: () => {
            removeNode(contextMenu.nodeId!);
            closeContextMenu();
          },
          danger: true,
        },
        {
          label: "Disconnect All",
          icon: "🔌",
          action: () => {
            disconnectAllFromNode(contextMenu.nodeId!);
            closeContextMenu();
          },
        },
        {
          label: "View Code",
          icon: "📄",
          action: () => {
            toggleInspector(contextMenu.nodeId);
            closeContextMenu();
          },
        },
      ]
    : [];

  const canvasMenuItems: MenuItem[] = [
    {
      label: "Add Source Node",
      icon: "📥",
      action: () => {
        addNode("source", contextMenu.position, "New Source");
        closeContextMenu();
      },
    },
    {
      label: "Add Transform Node",
      icon: "🔄",
      action: () => {
        addNode("transform", contextMenu.position, "New Transform");
        closeContextMenu();
      },
    },
    {
      label: "Add Target Node",
      icon: "📤",
      action: () => {
        addNode("model", contextMenu.position, "New Target");
        closeContextMenu();
      },
    },
    {
      label: "Paste",
      icon: "📋",
      action: () => {
        // Paste is a placeholder — no clipboard state in current store
        closeContextMenu();
      },
    },
    {
      label: "Select All",
      icon: "☑️",
      action: () => {
        selectAllNodes();
        closeContextMenu();
      },
    },
    {
      label: "Reset View",
      icon: "🔍",
      action: () => {
        resetView();
        closeContextMenu();
      },
    },
  ];

  const items = contextMenu.type === "node" ? nodeMenuItems : canvasMenuItems;

  // ── Render via portal ───────────────────────────────────────────────────

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={contextMenu.type === "node" ? "Node context menu" : "Canvas context menu"}
      style={{
        position: "absolute",
        top: contextMenu.position.y,
        left: contextMenu.position.x,
        zIndex: 9999,
      }}
      className="context-menu"
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          className={`context-menu-item${item.danger ? " context-menu-item--danger" : ""}`}
          onClick={item.action}
        >
          <span className="context-menu-item__icon">{item.icon}</span>
          <span className="context-menu-item__label">{item.label}</span>
        </button>
      ))}

      {/* Inline styles using Stitch design tokens */}
      <style jsx>{`
        .context-menu {
          background: var(--color-surface-container-lowest);
          border: 1px solid var(--color-outline-variant);
          border-radius: 0px;
          box-shadow: var(--shadow-brutalist-soft);
          padding: 4px 0;
          min-width: 180px;
          font-family: var(--font-body);
          overflow: hidden;
        }

        .context-menu-item {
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

        .context-menu-item:hover {
          background: var(--color-surface-container-low);
        }

        .context-menu-item:focus-visible {
          outline: 2px solid var(--color-primary);
          outline-offset: -2px;
        }

        .context-menu-item--danger {
          color: var(--color-error);
        }

        .context-menu-item--danger:hover {
          background: var(--color-error-container);
        }

        .context-menu-item__icon {
          font-size: 14px;
          width: 20px;
          text-align: center;
          flex-shrink: 0;
        }

        .context-menu-item__label {
          flex: 1;
        }
      `}</style>
    </div>,
    document.body,
  );
}
