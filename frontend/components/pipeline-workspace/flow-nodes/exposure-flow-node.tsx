"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Exposure — pink accent */
function ExposureFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "visibility",
        accentColor: "#e91e63",
        typeLabel: "Exposure",
      }}
    />
  );
}

export const ExposureFlowNode = memo(ExposureFlowNodeComponent);
