"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Virtual Object — amber accent */
function VirtualObjectFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "layers",
        accentColor: "#f57c00",
        typeLabel: "Virtual Object",
      }}
    />
  );
}

export const VirtualObjectFlowNode = memo(VirtualObjectFlowNodeComponent);
