"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Start — green accent, play_arrow icon */
function StartFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "play_arrow",
        accentColor: "#2e7d32",
        typeLabel: "Start",
      }}
    />
  );
}

export const StartFlowNode = memo(StartFlowNodeComponent);
