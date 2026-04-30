"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

function SourceTableFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode =
    canvasNode.config.nodeMode ?? "output-only";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  return (
    <div className="relative" style={{ width: canvasNode.width }}>
      {showLeftHandle && (
        <Handle
          type="target"
          position={Position.Left}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
          }}
        />
      )}

      <div
        style={{
          background: "var(--color-surface-container-lowest)",
          boxShadow: "var(--shadow-brutalist)",
          borderLeft: "4px solid var(--color-primary)",
          borderRadius: "8px 0 0 8px",
          padding: "12px",
          cursor: "grab",
          transition: "transform 0.1s ease",
          outline: selected
            ? "2px solid var(--color-primary)"
            : "none",
          outlineOffset: selected ? "2px" : undefined,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Icon name="table_chart" size={16} className="text-on-surface-variant" />
          <span
            style={{
              fontFamily: "var(--font-headline)",
              fontSize: "var(--text-title-md)",
              color: "var(--color-on-surface)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {canvasNode.label}
          </span>
        </div>
        <span
          style={{
            fontFamily: "var(--font-label)",
            fontSize: "var(--text-label-sm)",
            color: "var(--color-on-surface-variant)",
            textTransform: "uppercase",
            letterSpacing: "0.1em",
            display: "block",
            marginTop: "2px",
          }}
        >
          source table
        </span>
      </div>

      {showRightHandle && (
        <Handle
          type="source"
          position={Position.Right}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
          }}
        />
      )}
    </div>
  );
}

export const SourceTableFlowNode = memo(SourceTableFlowNodeComponent);
