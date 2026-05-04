"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Semantic Model — deep purple accent */
function SemanticModelFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "hub",
        accentColor: "#7c4dff",
        typeLabel: "Semantic Model",
      }}
    />
  );
}

export const SemanticModelFlowNode = memo(SemanticModelFlowNodeComponent);
