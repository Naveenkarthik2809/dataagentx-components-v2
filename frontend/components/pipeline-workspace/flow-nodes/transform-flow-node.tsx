"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode, TransformSubtype } from "@/lib/pipeline-workspace/types";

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

function TransformFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode =
    canvasNode.config.nodeMode ?? "input-output";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  const icon = canvasNode.config.transformType
    ? transformIcons[canvasNode.config.transformType] ?? "transform"
    : "transform";

  const subtypeLabel = canvasNode.config.transformType
    ? canvasNode.config.transformType.replace(/-/g, " ")
    : "transform";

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
          borderLeft: "4px solid var(--color-tertiary)",
          clipPath: "polygon(8px 0, 100% 0, 100% 100%, 0 100%, 0 8px)",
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
          <Icon name={icon} size={16} className="text-on-surface-variant" />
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
          {subtypeLabel}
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

export const TransformFlowNode = memo(TransformFlowNodeComponent);
