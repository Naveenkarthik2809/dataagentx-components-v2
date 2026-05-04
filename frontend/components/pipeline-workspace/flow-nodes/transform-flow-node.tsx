"use client";

import { memo, useMemo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";
import type { TransformSubtype } from "@/lib/pipeline-workspace/types";

const transformIcons: Record<TransformSubtype, string> = {
  "deduplication": "filter_list",
  "type-casting": "swap_horiz",
  "null-handling": "block",
  "data-validation": "verified",
  "standardization": "straighten",
  "pii-masking": "shield",
  "filter": "filter_alt",
  "join": "merge_type",
  "aggregate": "functions",
  "custom-expression": "code",
};

/** Transform — teal accent, icon varies by subtype */
function TransformFlowNodeComponent(props: PipelineNodeProps) {
  const { canvasNode } = props.data;

  const config = useMemo(() => {
    const subtype = canvasNode.config.transformType;
    const icon = subtype ? (transformIcons[subtype] ?? "transform") : "transform";
    const typeLabel = subtype ? subtype.replace(/-/g, " ") : "Transform";

    return {
      icon,
      accentColor: "#00897b",
      typeLabel,
    };
  }, [canvasNode.config.transformType]);

  return <PipelineRectNode {...props} config={config} />;
}

export const TransformFlowNode = memo(TransformFlowNodeComponent);
