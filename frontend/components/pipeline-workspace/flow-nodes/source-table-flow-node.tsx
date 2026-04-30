"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/** Source Table — Hexagon shape, blue (same family as Source) */
function SourceTableFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode = canvasNode.config.nodeMode ?? "output-only";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  return (
    <div
      className="relative flex flex-col items-center"
      style={{ width: canvasNode.width, cursor: "grab" }}
    >
      {/* Label */}
      <span
        style={{
          fontFamily: "var(--font-headline)",
          fontSize: "var(--text-label-sm)",
          color: "var(--color-on-surface)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          textAlign: "center",
          marginBottom: 4,
        }}
      >
        {canvasNode.label}
      </span>

      {/* Card wrapper */}
      <div
        style={{
          position: "relative",
          width: 96,
          height: 96,
          border: selected ? "2px solid var(--color-primary)" : "2px solid var(--color-outline-variant)",
          borderRadius: 12,
          background: "var(--color-surface-container-lowest)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: selected ? "0 0 0 2px var(--color-primary)" : undefined,
        }}
      >
        {showLeftHandle && (
          <Handle
            type="target"
            position={Position.Left}
            style={{
              width: 10,
              height: 10,
              background: "var(--color-surface-container-highest)",
              border: "2px solid var(--color-outline-variant)",
              borderRadius: "50%",
            }}
          />
        )}

        {/* Hexagon icon shape */}
        <div
          style={{
            width: 64,
            height: 64,
            background: "linear-gradient(135deg, #42a5f5, #1e88e5)",
            clipPath: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="table_chart" size={28} style={{ color: "#fff" }} />
        </div>

        {showRightHandle && (
          <Handle
            type="source"
            position={Position.Right}
            style={{
              width: 10,
              height: 10,
              background: "var(--color-surface-container-highest)",
              border: "2px solid var(--color-outline-variant)",
              borderRadius: "50%",
            }}
          />
        )}
      </div>

      {/* Type label */}
      <span
        style={{
          fontFamily: "var(--font-label)",
          fontSize: "var(--text-label-sm)",
          color: "var(--color-on-surface-variant)",
          textTransform: "uppercase",
          letterSpacing: "0.1em",
          marginTop: 4,
        }}
      >
        Source Table
      </span>
    </div>
  );
}

export const SourceTableFlowNode = memo(SourceTableFlowNodeComponent);
