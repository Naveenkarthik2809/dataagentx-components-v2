"use client";

import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/**
 * Shared rectangular node component used by all pipeline flow node types.
 * Renders a consistent rounded-rectangle card with a colored icon on the left
 * and the node label on the right. Handles sit outside the card so they render
 * as full circles and are never clipped.
 */

export interface RectNodeConfig {
  /** Material icon name */
  icon: string;
  /** Background color for the icon strip */
  accentColor: string;
  /** Fallback label shown below the card (e.g. "Source Table", "Transform") */
  typeLabel: string;
}

function PipelineRectNodeComponent({
  data,
  selected,
  config,
}: PipelineNodeProps & { config: RectNodeConfig }) {
  const { canvasNode } = data;

  const nodeMode: NodeMode =
    canvasNode.config.nodeMode ??
    (canvasNode.type === "source" || canvasNode.type === "source-table"
      ? "output-only"
      : canvasNode.type === "model"
        ? "input-only"
        : "input-output");

  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  return (
    <div style={{ cursor: "grab", position: "relative" }}>
      {/* ── Handles — placed on the outer wrapper so they are never clipped ── */}
      {showLeftHandle && (
        <Handle
          id="left"
          type="target"
          position={Position.Left}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
            zIndex: 10,
          }}
        />
      )}
      {showRightHandle && (
        <Handle
          id="right"
          type="source"
          position={Position.Right}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
            zIndex: 10,
          }}
        />
      )}

      {/* ── Rectangular card ──────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          width: 180,
          height: 48,
          borderRadius: 8,
          border: selected
            ? "2px solid var(--color-primary)"
            : "1.5px solid var(--color-outline-variant)",
          background: "var(--color-surface-container-lowest)",
          boxShadow: selected
            ? "0 0 0 2px var(--color-primary)"
            : "0 1px 3px rgba(0,0,0,0.08)",
          overflow: "hidden",
        }}
      >
        {/* Icon strip */}
        <div
          style={{
            width: 44,
            minWidth: 44,
            height: "100%",
            background: config.accentColor,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={config.icon} size={22} className="text-white" />
        </div>

        {/* Label area */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            padding: "4px 10px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-headline)",
              fontSize: 12,
              fontWeight: 600,
              color: "var(--color-on-surface)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              lineHeight: 1.3,
            }}
          >
            {canvasNode.label}
          </span>
          <span
            style={{
              fontFamily: "var(--font-label)",
              fontSize: 10,
              color: "var(--color-on-surface-variant)",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              lineHeight: 1.3,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {config.typeLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

export const PipelineRectNode = memo(PipelineRectNodeComponent);
