"use client";

import { memo, useMemo, useState } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { PipelineNodeProps } from "./types";
import type { RerouteBranch } from "@/lib/pipeline-workspace/types";

/**
 * RerouteFlowNode — a custom ReactFlow node for the Reroute pipeline node.
 *
 * Renders a single input Handle on the left and dynamic output Handles on the
 * right — one per user-defined branch plus a permanent "Else" default branch.
 * Branch labels are displayed next to each output port handle.
 * The node height is calculated dynamically based on the number of branches.
 */

interface BranchHandle {
  id: string;
  label: string;
  isDefault: boolean;
}

/** Fixed node height — does not grow with branches */
const NODE_HEIGHT = 72;
/** Node width */
const NODE_WIDTH = 200;
/** Icon strip width */
const ICON_STRIP_WIDTH = 44;

function RerouteFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;
  const [hovered, setHovered] = useState(false);

  // Per-node execution status for canvas visualization
  const execStatus = usePipelineExecutionStore((s) => s.nodeExecutionStatus[canvasNode.id]);
  const isRunning = execStatus === "running";

  // Derive branch handles from the node config
  const handles: BranchHandle[] = useMemo(() => {
    const config = canvasNode.config as Record<string, unknown>;
    const branches = (config.branches as RerouteBranch[]) ?? [];
    return [
      ...branches.map((b) => ({ id: b.id, label: b.label, isDefault: false })),
      { id: "else", label: "Else", isDefault: true },
    ];
  }, [canvasNode.config]);

  // Fixed node height — handles are evenly distributed within the fixed height
  const nodeHeight = NODE_HEIGHT;
  const handleSpacing = nodeHeight / (handles.length + 1);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().selectNode(canvasNode.id);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    useWorkspaceStore.getState().selectNode(canvasNode.id);
  };

  const handleRun = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (pipelineId) {
      useWorkspaceStore.getState().openRunner("run");
      usePipelineExecutionStore.getState().executeNode(pipelineId, canvasNode.id);
    }
  };

  const handleRunAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (pipelineId) {
      useWorkspaceStore.getState().openRunner("run");
      usePipelineExecutionStore.getState().executePipeline(pipelineId, { dry_run: false });
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().removeNode(canvasNode.id);
  };

  const handleDisconnect = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().disconnectAllFromNode(canvasNode.id);
  };

  return (
    <div
      style={{ cursor: "grab", position: "relative", marginTop: -40 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Invisible hover extension area above the node */}
      <div style={{ height: 40 }} />

      {/* Node content wrapper — handles and card */}
      <div style={{ position: "relative" }} onClick={handleClick} onContextMenu={handleContextMenu}>
        {/* ── Hover Toolbar — above the node ── */}
        {hovered && (
          <div
            style={{
              position: "absolute",
              top: -40,
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
              alignItems: "center",
              gap: 2,
              background: "var(--color-surface-container-lowest)",
              border: "1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent)",
              borderRadius: 6,
              padding: "3px 4px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
              zIndex: 50,
            }}
          >
            <button
              type="button"
              onClick={handleRun}
              disabled={isRunning}
              title="Run"
              style={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                borderRadius: 4,
                cursor: isRunning ? "not-allowed" : "pointer",
                color: "var(--color-on-surface-variant)",
                opacity: isRunning ? 0.5 : 1,
              }}
              onMouseOver={(e) => { if (!isRunning) e.currentTarget.style.background = "var(--color-surface-container-high)"; }}
              onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <Icon name={isRunning ? "hourglass_empty" : "play_arrow"} size={16} />
            </button>
            <button
              type="button"
              onClick={handleRunAll}
              title="Run All"
              style={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                borderRadius: 4,
                cursor: "pointer",
                color: "var(--color-on-surface-variant)",
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
              onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <Icon name="fast_forward" size={16} />
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              title="Disconnect"
              style={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                borderRadius: 4,
                cursor: "pointer",
                color: "var(--color-on-surface-variant)",
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
              onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <Icon name="link_off" size={16} />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              title="Delete"
              style={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                borderRadius: 4,
                cursor: "pointer",
                color: "var(--color-error)",
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
              onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <Icon name="delete" size={16} />
            </button>
          </div>
        )}

        {/* ── Input Handle — single target on the left ── */}
        <Handle
          id="left"
          type="target"
          position={Position.Left}
          style={{
            top: "50%",
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
            zIndex: 10,
          }}
        />

        {/* ── Dynamic Output Handles — one per branch on the right ── */}
        {handles.map((handle, idx) => (
          <Handle
            key={handle.id}
            id={handle.id}
            type="source"
            position={Position.Right}
            style={{
              top: handleSpacing * (idx + 1),
              width: 12,
              height: 12,
              background: "var(--color-surface-container-highest)",
              border: handle.isDefault
                ? "2px dashed var(--color-outline-variant)"
                : "2px solid var(--color-outline-variant)",
              borderRadius: "50%",
              zIndex: 10,
            }}
          />
        ))}

        {/* ── Rectangular card ── */}
        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            width: NODE_WIDTH,
            height: nodeHeight,
            borderRadius: 18,
            border: selected
              ? "2px solid var(--color-primary)"
              : execStatus === "pending"
                ? "2px dashed color-mix(in srgb, var(--color-outline-variant) 60%, transparent)"
                : "1.5px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent)",
            background: "var(--color-surface-container-lowest)",
            boxShadow: selected
              ? "0 0 0 2px var(--color-primary)"
              : "0 1px 3px rgba(0,0,0,0.08)",
            overflow: "hidden",
            position: "relative",
            opacity: execStatus === "pending" ? 0.65 : 1,
            transition: "border 0.3s, opacity 0.3s, outline-color 0.3s",
            outline: execStatus === "running"
              ? "2.5px solid var(--color-primary)"
              : execStatus === "completed"
                ? "2.5px solid #22c55e"
                : execStatus === "failed"
                  ? "2.5px solid var(--color-error)"
                  : "2.5px solid transparent",
            outlineOffset: execStatus && execStatus !== "pending" ? "3px" : "0px",
            animation: execStatus === "running" ? "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite" : undefined,
          }}
        >
          {/* Execution status badge */}
          {execStatus === "running" && (
            <div
              style={{
                position: "absolute",
                top: -10,
                right: -10,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "var(--color-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 30,
                boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" style={{ animation: "spin 1s linear infinite" }}>
                <circle opacity="0.25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4" />
                <path opacity="0.75" fill="white" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            </div>
          )}
          {execStatus === "completed" && (
            <div
              style={{
                position: "absolute",
                top: -10,
                right: -10,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "#22c55e",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 30,
                boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              }}
            >
              <Icon name="check" size={12} className="text-white" />
            </div>
          )}
          {execStatus === "failed" && (
            <div
              style={{
                position: "absolute",
                top: -10,
                right: -10,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "var(--color-error)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 30,
                boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              }}
            >
              <Icon name="close" size={12} className="text-white" />
            </div>
          )}

          {/* Icon strip */}
          <div
            style={{
              width: ICON_STRIP_WIDTH,
              minWidth: ICON_STRIP_WIDTH,
              height: "100%",
              background: "#1565c0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="alt_route" size={22} className="text-white" />
          </div>

          {/* Label area with node label and branch summary */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              padding: "6px 10px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              position: "relative",
            }}
          >
            {/* Node label */}
            <span
              style={{
                fontFamily: "var(--font-body)",
                fontSize: 13,
                fontWeight: 500,
                color: "var(--color-on-surface)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                lineHeight: 1.3,
              }}
            >
              {canvasNode.label}
            </span>

            {/* Branch count summary */}
            <span
              style={{
                fontFamily: "var(--font-label)",
                fontSize: 10,
                color: "var(--color-on-surface-variant)",
                opacity: 0.7,
                marginTop: 2,
              }}
            >
              {handles.length - 1} branch{handles.length - 1 !== 1 ? "es" : ""} + else
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const RerouteFlowNode = memo(RerouteFlowNodeComponent);
