"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/** Semantic Model — Wide hexagon shape, deep purple */
function SemanticModelFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode = canvasNode.config.nodeMode ?? "input-output";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  const entityCount = canvasNode.config.semanticModelEntities?.length ?? 0;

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
          border: selected ? "2px solid var(--color-tertiary)" : "2px solid var(--color-outline-variant)",
          borderRadius: 12,
          background: "var(--color-surface-container-lowest)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: selected ? "0 0 0 2px var(--color-tertiary)" : undefined,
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

        {/* Wide hexagon icon shape */}
        <div
          style={{
            width: 68,
            height: 58,
            background: "linear-gradient(135deg, #b388ff, #7c4dff)",
            clipPath: "polygon(10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%, 0% 50%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="hub" size={26} style={{ color: "#fff" }} />
        </div>

        {/* Entity count badge */}
        {entityCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: 4,
              right: 4,
              fontFamily: "var(--font-label)",
              fontSize: 10,
              color: "#fff",
              background: "#7c4dff",
              borderRadius: 8,
              padding: "1px 5px",
              fontWeight: 600,
              minWidth: 16,
              textAlign: "center",
            }}
          >
            {entityCount}
          </span>
        )}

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
        Semantic Model
      </span>
    </div>
  );
}

export const SemanticModelFlowNode = memo(SemanticModelFlowNodeComponent);
