"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Source Table — blue accent */
function SourceTableFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "table_chart",
        accentColor: "#1e88e5",
        typeLabel: "Source Table",
      }}
    />
  );
}

export const SourceTableFlowNode = memo(SourceTableFlowNodeComponent);
