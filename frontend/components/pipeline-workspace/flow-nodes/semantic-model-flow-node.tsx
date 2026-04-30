"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

function SemanticModelFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode =
    canvasNode.config.nodeMode ?? "input-output";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  const entityCount = canvasNode.config.semanticModelEntities?.length ?? 0;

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
          background: "linear-gradient(135deg, var(--color-tertiary-container) 0%, var(--color-surface-container-lowest) 30%)",
          boxShadow: "var(--shadow-brutalist)",
          clipPath: "polygon(10% 0, 90% 0, 100% 50%, 90% 100%, 10% 100%, 0 50%)",
          padding: "12px 20px",
          cursor: "grab",
          transition: "transform 0.1s ease",
          outline: selected
            ? "2px solid var(--color-tertiary-container)"
            : "none",
          outlineOffset: selected ? "2px" : undefined,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Icon name="hub" size={16} className="text-on-surface-variant" />
          <span
            style={{
              fontFamily: "var(--font-headline)",
              fontSize: "var(--text-title-md)",
              color: "var(--color-on-surface)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              flex: 1,
            }}
          >
            {canvasNode.label}
          </span>
          {entityCount > 0 && (
            <span
              style={{
                fontFamily: "var(--font-label)",
                fontSize: "var(--text-label-sm)",
                color: "var(--color-on-tertiary-container)",
                background: "var(--color-tertiary-container)",
                padding: "2px 6px",
                fontWeight: 600,
                minWidth: 20,
                textAlign: "center",
              }}
            >
              {entityCount}
            </span>
          )}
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
          semantic model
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

export const SemanticModelFlowNode = memo(SemanticModelFlowNodeComponent);
