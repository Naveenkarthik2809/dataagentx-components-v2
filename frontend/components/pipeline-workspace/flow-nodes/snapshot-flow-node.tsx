"use client";

import { memo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";

/** Snapshot — slate accent */
function SnapshotFlowNodeComponent(props: PipelineNodeProps) {
  return (
    <PipelineRectNode
      {...props}
      config={{
        icon: "photo_camera",
        accentColor: "#546e7a",
        typeLabel: "Snapshot",
      }}
    />
  );
}

export const SnapshotFlowNode = memo(SnapshotFlowNodeComponent);
