"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/** Domain Model — Pentagon shape, deep teal */
function DomainModelFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;

  const nodeMode: NodeMode = canvasNode.config.nodeMode ?? "input-output";
  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  const entityCount = canvasNode.config.domainModelEntities?.length ?? 0;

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

        {/* Pentagon icon shape */}
        <div
          style={{
            width: 64,
            height: 62,
            background: "linear-gradient(135deg, #4db6ac, #00695c)",
            clipPath: "polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 6,
          }}
        >
          <Icon name="account_tree" size={26} style={{ color: "#fff" }} />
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
              background: "#00695c",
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
        Domain Model
      </span>
    </div>
  );
}

export const DomainModelFlowNode = memo(DomainModelFlowNodeComponent);
