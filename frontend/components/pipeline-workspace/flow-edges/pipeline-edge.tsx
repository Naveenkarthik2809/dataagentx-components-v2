"use client";

import { memo } from "react";
import {
  getBezierPath,
  BaseEdge,
  useStore,
  type EdgeProps,
} from "@xyflow/react";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";

/**
 * PipelineEdge — Custom React Flow edge component.
 *
 * - Renders a curved bezier path with a filled directional arrow marker
 * - Highlights when the source or target node is selected
 * - Highlights based on pipeline execution status (running/completed/failed)
 * - Provides an invisible wider hit area for click-to-delete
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

  // Execution status for edge coloring — based on source node's status
  const sourceExecStatus = usePipelineExecutionStore((s) => s.nodeExecutionStatus[source]);
  const targetExecStatus = usePipelineExecutionStore((s) => s.nodeExecutionStatus[target]);

  // Edge color logic:
  // - Source completed + target completed → green (data flowed through)
  // - Source completed + target running → primary/blue (data flowing now)
  // - Source completed + target pending → light green (ready to flow)
  // - Any node failed → red
  // - Otherwise → default gray or selection highlight
  let edgeColor: string;
  let edgeWidth: number;
  let edgeAnimation: string | undefined;

  if (sourceExecStatus === "failed" || targetExecStatus === "failed") {
    edgeColor = "var(--color-error)";
    edgeWidth = 2.5;
  } else if (sourceExecStatus === "completed" && targetExecStatus === "running") {
    edgeColor = "var(--color-primary)";
    edgeWidth = 2.5;
    edgeAnimation = "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite";
  } else if (sourceExecStatus === "completed" && targetExecStatus === "completed") {
    edgeColor = "#22c55e";
    edgeWidth = 2.5;
  } else if (sourceExecStatus === "completed" && targetExecStatus === "pending") {
    edgeColor = "#86efac";
    edgeWidth = 2;
  } else if (sourceExecStatus === "running") {
    edgeColor = "var(--color-primary)";
    edgeWidth = 2;
  } else if (isHighlighted) {
    edgeColor = "var(--color-primary)";
    edgeWidth = 2.5;
  } else {
    edgeColor = "#9e9e9e";
    edgeWidth = 1.5;
  }

  const markerId = `arrow-marker-${id}`;

  return (
    <>
      {/* SVG marker definition for filled directional arrow */}
      <defs>
        <marker
          id={markerId}
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="5"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path
            d="M0,1 L9,5 L0,9 Z"
            fill={edgeColor}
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
          strokeWidth: edgeWidth,
          transition: "stroke 0.3s ease, stroke-width 0.3s ease",
          animation: edgeAnimation,
        }}
      />
    </>
  );
}

export const PipelineEdge = memo(PipelineEdgeComponent);
