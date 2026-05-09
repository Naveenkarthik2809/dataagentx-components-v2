"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Model / Target — indigo accent */
function ModelFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "table_chart",
        accentColor: "#536dfe",
        typeLabel: "Target",
      }}
    />
  );
}

export const ModelFlowNode = memo(ModelFlowNodeComponent);
