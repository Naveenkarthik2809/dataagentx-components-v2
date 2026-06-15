"use client";

import { memo, useMemo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/**
 * RerouteFlowNode — uses the standard PipelineRectNode with the reroute icon
 * and "logic" type label. Renders identically to Filter/Transform nodes:
 * single input port on the left, single output port on the right.
 */
function RerouteFlowNodeComponent(props: PipelineNodeProps) {
  const config = useMemo(() => ({
    icon: "alt_route",
    accentColor: "#1565c0",
    typeLabel: "logic",
  }), []);

  return <PipelineRectNode {...props} config={config} />;
}

export const RerouteFlowNode = memo(RerouteFlowNodeComponent);
