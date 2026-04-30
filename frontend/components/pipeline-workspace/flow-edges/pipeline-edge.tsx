"use client";

import { memo } from "react";
import {
  getBezierPath,
  BaseEdge,
  useStore,
  type EdgeProps,
} from "@xyflow/react";

/**
 * PipelineEdge — Custom React Flow edge component.
 *
 * - Renders a curved bezier path with a directional arrow marker
 * - Highlights when the source or target node is selected
 * - Provides an invisible wider hit area for click-to-delete
 * - Uses Stitch design tokens for colors
 *
 * Validates: Requirements 1.6, 11.1
 */
function PipelineEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  source,
  target,
}: EdgeProps) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  // Check if source or target node is selected to highlight the edge
  const isHighlighted = useStore((state) => {
    const sourceNode = state.nodeLookup.get(source);
    const targetNode = state.nodeLookup.get(target);
    return !!(sourceNode?.selected || targetNode?.selected);
  });

  const edgeColor = isHighlighted
    ? "var(--color-primary)"
    : "var(--color-outline-variant)";

  const markerId = `arrow-marker-${id}`;

  return (
    <>
      {/* SVG marker definition for directional arrow */}
      <defs>
        <marker
          id={markerId}
          markerWidth="12"
          markerHeight="12"
          refX="10"
          refY="6"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path
            d="M2,2 L10,6 L2,10"
            fill="none"
            stroke={edgeColor}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>

      {/* Invisible wider hit area for easier click-to-delete */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        className="react-flow__edge-interaction"
        style={{ cursor: "pointer" }}
      />

      {/* Visible edge path */}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={`url(#${markerId})`}
        style={{
          ...style,
          stroke: edgeColor,
          strokeWidth: isHighlighted ? 2.5 : 1.5,
          transition: "stroke 0.15s ease, stroke-width 0.15s ease",
        }}
      />
    </>
  );
}

export const PipelineEdge = memo(PipelineEdgeComponent);
