"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/** Exposure — Right-arrow / chevron shape, pink */
function ExposureFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode = canvasNode.config.nodeMode ?? "input-output";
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

        {/* Arrow / chevron icon shape */}
        <div
          style={{
            width: 64,
            height: 56,
            background: "linear-gradient(135deg, #f48fb1, #e91e63)",
            clipPath: "polygon(0 0, 75% 0, 100% 50%, 75% 100%, 0 100%, 25% 50%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingLeft: 8,
          }}
        >
          <Icon name="visibility" size={24} style={{ color: "#fff" }} />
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
        Exposure
      </span>
    </div>
  );
}

export const ExposureFlowNode = memo(ExposureFlowNodeComponent);
