"use client";

import { useCallback, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import type { CanvasNode as CanvasNodeType, TransformSubtype, NodeMode } from "@/lib/pipeline-workspace/types";

// ── Shape + color config per node type ──────────────────────────────────────

interface ShapeConfig {
  icon: string;
  gradient: string;
  clipPath?: string;
  borderRadius?: string;
  typeLabel: string;
}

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

function getShapeConfig(node: CanvasNodeType): ShapeConfig {
  switch (node.type) {
    case "source":
      return { icon: "database", gradient: "linear-gradient(135deg, #42a5f5, #1e88e5)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Bridge" };
    case "source-table":
      return { icon: "table_chart", gradient: "linear-gradient(135deg, #42a5f5, #1e88e5)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Bridge" };
    case "table-input":
      return { icon: "table_view", gradient: "linear-gradient(135deg, #42a5f5, #1e88e5)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Bridge" };
    case "multi-table-input":
      return { icon: "table_chart", gradient: "linear-gradient(135deg, #42a5f5, #1565c0)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Bridge" };
    case "table-output":
      return { icon: "output", gradient: "linear-gradient(135deg, #ef5350, #b71c1c)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Table Output" };
    case "rewrite-table":
      return { icon: "table_rows", gradient: "linear-gradient(135deg, #f57c00, #e65100)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Rewrite Table" };
    case "table-update":
      return { icon: "edit_note", gradient: "linear-gradient(135deg, #fbc02d, #f57f17)", clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)", typeLabel: "Table Update" };
    case "transform":
      return { icon: node.config.transformType ? (transformIcons[node.config.transformType] ?? "transform") : "transform", gradient: "linear-gradient(135deg, #26c6da, #00897b)", borderRadius: "14px", typeLabel: node.config.transformType?.replace(/-/g, " ") ?? "Transform" };
    case "model":
      return { icon: "table_chart", gradient: "linear-gradient(135deg, #7c4dff, #536dfe)", borderRadius: "50%", typeLabel: "Bridge" };
    case "virtual-object":
      return { icon: "layers", gradient: "linear-gradient(135deg, #ffb74d, #f57c00)", clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)", typeLabel: "Virtual Object" };
    case "test":
      return { icon: "bug_report", gradient: "linear-gradient(135deg, #ef5350, #c62828)", clipPath: "polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)", typeLabel: "Test" };
    case "snapshot":
      return { icon: "photo_camera", gradient: "linear-gradient(135deg, #90a4ae, #546e7a)", borderRadius: "24px", typeLabel: "Snapshot" };
    case "exposure":
      return { icon: "visibility", gradient: "linear-gradient(135deg, #f48fb1, #e91e63)", clipPath: "polygon(0 0, 75% 0, 100% 50%, 75% 100%, 0 100%, 25% 50%)", typeLabel: "Exposure" };
    case "semantic-model":
      return { icon: "hub", gradient: "linear-gradient(135deg, #b388ff, #7c4dff)", clipPath: "polygon(10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%, 0% 50%)", typeLabel: "Semantic Model" };
    case "domain-model":
      return { icon: "account_tree", gradient: "linear-gradient(135deg, #4db6ac, #00695c)", clipPath: "polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%)", typeLabel: "Domain Model" };
    case "s3-load":
      return { icon: "cloud_upload", gradient: "linear-gradient(135deg, #ff9800, #e65100)", borderRadius: "14px", typeLabel: "S3 Load" };
    case "ai-parser":
      return { icon: "psychology", gradient: "linear-gradient(135deg, #ab47bc, #7b1fa2)", borderRadius: "14px", typeLabel: "AI Parser" };
    case "files":
      return { icon: "folder_open", gradient: "linear-gradient(135deg, #66bb6a, #2e7d32)", borderRadius: "14px", typeLabel: "Files" };
    case "vision-model":
      return { icon: "visibility", gradient: "linear-gradient(135deg, #ec407a, #c2185b)", borderRadius: "14px", typeLabel: "Vision Model" };
    default:
      return { icon: "transform", gradient: "linear-gradient(135deg, #26c6da, #00897b)", borderRadius: "14px", typeLabel: "Node" };
  }
}

// ── Component ───────────────────────────────────────────────────────────────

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

  // Per-node execution status from the execution store
  const execStatus = usePipelineExecutionStore((s) => s.nodeExecutionStatus[node.id]);

  const dragRef = useRef<{ startX: number; startY: number; nodeX: number; nodeY: number } | null>(null);

  const shape = getShapeConfig(node);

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
        x: dragRef.current.nodeX + dx,
        y: dragRef.current.nodeY + dy,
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

  // Connector visibility based on nodeMode
  const nodeMode: NodeMode = node.config.nodeMode
    ?? (node.type === "start" ? "output-only"
      : node.type === "model" ? "input-only"
      : "input-output");
  const showLeftConnector = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightConnector = nodeMode === "output-only" || nodeMode === "input-output";

  return (
    <div
      className={`absolute group select-none ${node.selected ? "z-20" : "z-10"}`}
      style={{ left: node.position.x, top: node.position.y, width: node.width }}
    >
      {/* Node body */}
      <button
        type="button"
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        className="w-full flex flex-col items-center cursor-move"
      >
        {/* Label */}
        <span className="font-medium text-sm text-on-surface truncate max-w-full text-center mb-1">
          {node.label}
        </span>

        {/* Card with shape */}
        <div
          className={`relative flex items-center justify-center transition-all ${
            node.selected ? "ring-2 ring-primary ring-offset-1 ring-offset-surface" : ""
          } ${
            execStatus === "running" ? "animate-pulse" : ""
          }`}
          style={{
            width: 96,
            height: 96,
            borderRadius: 18,
            border: node.selected
              ? "2px solid var(--color-primary)"
              : execStatus === "pending"
              ? "2px dashed color-mix(in srgb, var(--color-outline-variant) 60%, transparent)"
              : "2px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent)",
            background: "var(--color-surface-container-lowest)",
            opacity: execStatus === "pending" ? 0.65 : 1,
            outline: execStatus === "running"
              ? "2.5px solid var(--color-primary)"
              : execStatus === "completed"
              ? "2.5px solid #22c55e"
              : execStatus === "failed"
              ? "2.5px solid var(--color-error)"
              : "2.5px solid transparent",
            outlineOffset: execStatus && execStatus !== "pending" ? "3px" : "0px",
            transition: "outline-color 0.3s, outline-offset 0.3s, opacity 0.3s",
          }}
        >
          {/* Execution status badge */}
          {execStatus === "running" && (
            <div className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-primary text-on-primary rounded-full flex items-center justify-center z-30 shadow-md">
              <svg className="animate-spin" width="12" height="12" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            </div>
          )}
          {execStatus === "completed" && (
            <div className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full flex items-center justify-center z-30 shadow-md" style={{ background: "#22c55e" }}>
              <Icon name="check" size={12} className="text-white" />
            </div>
          )}
          {execStatus === "failed" && (
            <div className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-error text-on-error rounded-full flex items-center justify-center z-30 shadow-md">
              <Icon name="close" size={12} />
            </div>
          )}
          {/* Left connector */}
          {showLeftConnector && (
            <div
              className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-surface-container-highest border-2 border-outline-variant/50 hover:border-primary hover:bg-primary/10 cursor-crosshair transition-colors z-30"
              style={{ borderRadius: "50%" }}
              onMouseDown={(e) => handleConnectorMouseDown(e, "left")}
              onMouseUp={handleConnectorMouseUp}
              role="button"
              aria-label={`Connect to ${node.label} input`}
              tabIndex={-1}
            />
          )}

          {/* Colored shape with icon */}
          <div
            style={{
              width: 60,
              height: 60,
              background: shape.gradient,
              clipPath: shape.clipPath,
              borderRadius: shape.borderRadius,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name={shape.icon} size={26} className="text-white" />
          </div>

          {/* Right connector */}
          {showRightConnector && (
            <div
              className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-surface-container-highest border-2 border-outline-variant/50 hover:border-primary hover:bg-primary/10 cursor-crosshair transition-colors z-30"
              style={{ borderRadius: "50%" }}
              onMouseDown={(e) => handleConnectorMouseDown(e, "right")}
              onMouseUp={handleConnectorMouseUp}
              role="button"
              aria-label={`Connect from ${node.label} output`}
              tabIndex={-1}
            />
          )}
        </div>

        {/* Type label */}
        <span className="font-medium text-sm text-on-surface-variant mt-1">
          {shape.typeLabel}
        </span>
      </button>

      {/* Delete button on hover */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          useWorkspaceStore.getState().removeNode(node.id);
        }}
        className="absolute -top-2 -right-2 w-5 h-5 bg-error text-on-error rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-30"
        aria-label={`Delete ${node.label}`}
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
