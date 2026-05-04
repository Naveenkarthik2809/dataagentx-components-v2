"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Test — red accent */
function TestFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "bug_report",
        accentColor: "#c62828",
        typeLabel: "Test",
      }}
    />
  );
}

export const TestFlowNode = memo(TestFlowNodeComponent);
