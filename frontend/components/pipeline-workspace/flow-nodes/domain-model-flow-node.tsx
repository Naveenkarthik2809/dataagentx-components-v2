"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Domain Model — deep teal accent */
function DomainModelFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "account_tree",
        accentColor: "#00695c",
        typeLabel: "Domain Model",
      }}
    />
  );
}

export const DomainModelFlowNode = memo(DomainModelFlowNodeComponent);
