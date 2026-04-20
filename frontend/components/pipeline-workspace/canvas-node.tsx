"use client";

import { useCallback, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { CanvasNode as CanvasNodeType, NodeType, TransformSubtype, NodeMode } from "@/lib/pipeline-workspace/types";

const nodeTypeStyles: Record<string, { border: string; icon: string }> = {
  "source": { border: "border-l-4 border-primary", icon: "database" },
  "source-table": { border: "border-l-4 border-primary", icon: "table_chart" },
  "transform": { border: "border-l-4 border-tertiary", icon: "transform" },
  "model": { border: "border-l-4 border-secondary", icon: "table_chart" },
  "virtual-object": { border: "border-l-4 border-on-surface-variant", icon: "layers" },
  "test": { border: "border-l-4 border-error", icon: "bug_report" },
  "snapshot": { border: "border-l-4 border-outline", icon: "photo_camera" },
  "exposure": { border: "border-l-4 border-tertiary-container", icon: "visibility" },
};

const transformIcons: Partial<Record<TransformSubtype, string>> = {
  "deduplication": "filter_list",
  "type-casting": "swap_horiz",
  "null-handling": "block",
  "data-validation": "verified",
  "standardization": "straighten",
  "pii-masking": "shield",
  "filter": "filter_alt",
  "join": "merge_type",
  "aggregate": "functions",
  "custom-expression": "code",
};

interface CanvasNodeProps {
  node: CanvasNodeType;
  zoom: number;
}

export function CanvasNodeComponent({ node, zoom }: CanvasNodeProps) {
  const {
    selectNode, toggleInspector,
    startDrag, startConnecting, endConnecting,
    connectingFrom, addConnection,
    updateNodePosition, endDrag,
  } = useWorkspaceStore();

  const dragRef = useRef<{ startX: number; startY: number; nodeX: number; nodeY: number } | null>(null);

  const style = nodeTypeStyles[node.type] ?? nodeTypeStyles["transform"];
  const icon = node.type === "transform" && node.config.transformType
    ? transformIcons[node.config.transformType] ?? "transform"
    : style.icon;

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    dragRef.current = { startX, startY, nodeX: node.position.x, nodeY: node.position.y };

    const handleMouseMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.startX) / zoom;
      const dy = (ev.clientY - dragRef.current.startY) / zoom;
      updateNodePosition(node.id, {
        x: Math.max(0, dragRef.current.nodeX + dx),
        y: Math.max(0, dragRef.current.nodeY + dy),
      });
    };

    const handleMouseUp = () => {
      dragRef.current = null;
      endDrag();
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    startDrag(node.id, { x: 0, y: 0 });
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }, [node.id, node.position, zoom, startDrag, endDrag, updateNodePosition]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    selectNode(node.id, e.shiftKey);
    toggleInspector(node.id);
  }, [node.id, selectNode, toggleInspector]);

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  const handleConnectorMouseDown = useCallback((e: React.MouseEvent, side: "left" | "right") => {
    e.stopPropagation();
    e.preventDefault();
    startConnecting(node.id, side);
  }, [node.id, startConnecting]);

  const handleConnectorMouseUp = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (connectingFrom && connectingFrom.nodeId !== node.id) {
      if (connectingFrom.side === "right") {
        addConnection(connectingFrom.nodeId, node.id);
      } else {
        addConnection(node.id, connectingFrom.nodeId);
      }
    }
    endConnecting();
  }, [connectingFrom, node.id, addConnection, endConnecting]);

  const subtypeLabel = node.type === "transform" && node.config.transformType
    ? node.config.transformType.replace(/-/g, " ")
    : node.type === "virtual-object" ? "virtual object"
    : node.type === "model" ? "target table"
    : node.type.replace(/-/g, " ");

  // Connector visibility based on nodeMode (fallback to type-based defaults)
  const nodeMode: NodeMode = node.config.nodeMode
    ?? (node.type === "source" || node.type === "source-table" ? "output-only"
      : node.type === "model" ? "input-only"
      : "input-output");
  const showLeftConnector = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightConnector = nodeMode === "output-only" || nodeMode === "input-output";

  return (
    <div
      className={`absolute group select-none ${node.selected ? "z-20" : "z-10"}`}
      style={{ left: node.position.x, top: node.position.y, width: node.width }}
    >
      {/* Left connector */}
      {showLeftConnector && (
        <div
          className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 bg-surface-container-highest border-2 border-outline-variant hover:border-primary hover:bg-primary-container cursor-crosshair transition-colors z-30"
          style={{ borderRadius: "50%" }}
          onMouseDown={(e) => handleConnectorMouseDown(e, "left")}
          onMouseUp={handleConnectorMouseUp}
          role="button"
          aria-label={`Connect to ${node.label} input`}
          tabIndex={-1}
        />
      )}

      {/* Node body */}
      <button
        type="button"
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        className={`w-full bg-surface-container-lowest shadow-brutalist p-3 cursor-move transition-all hover:-translate-y-0.5 hover:translate-x-0.5 ${style.border} ${
          node.selected ? "ring-2 ring-primary ring-offset-1 ring-offset-surface" : ""
        }`}
      >
        <div className="flex items-center gap-2">
          <Icon name={icon} size={16} className="text-on-surface-variant shrink-0" />
          <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface truncate text-left">
            {node.label}
          </span>
        </div>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block text-left">
          {subtypeLabel}
        </span>
      </button>

      {/* Right connector */}
      {showRightConnector && (
        <div
          className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 bg-surface-container-highest border-2 border-outline-variant hover:border-primary hover:bg-primary-container cursor-crosshair transition-colors z-30"
          style={{ borderRadius: "50%" }}
          onMouseDown={(e) => handleConnectorMouseDown(e, "right")}
          onMouseUp={handleConnectorMouseUp}
          role="button"
          aria-label={`Connect from ${node.label} output`}
          tabIndex={-1}
        />
      )}

      {/* Delete button on hover */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          useWorkspaceStore.getState().removeNode(node.id);
        }}
        className="absolute -top-2 -right-2 w-5 h-5 bg-error text-on-error flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-30"
        aria-label={`Delete ${node.label}`}
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
