"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Source — blue accent */
function SourceFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "database",
        accentColor: "#1e88e5",
        typeLabel: "Source",
      }}
    />
  );
}

export const SourceFlowNode = memo(SourceFlowNodeComponent);
