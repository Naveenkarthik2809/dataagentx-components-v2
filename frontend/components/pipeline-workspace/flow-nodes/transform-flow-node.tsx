"use client";

import { memo, useMemo } from "react";
import { PipelineRectNode } from "./pipeline-rect-node";
import type { PipelineNodeProps } from "./types";
import type { TransformSubtype, NodeType } from "@/lib/pipeline-workspace/types";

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
  "mapping": "swap_calls",
};

/** Category-based accent colors for different node types */
const nodeTypeColors: Partial<Record<NodeType, string>> = {
  transform: "#00897b",
  "transform-pipeline": "#00897b",
  join: "#7b1fa2",
  merge: "#7b1fa2",
  filter: "#00897b",
  aggregate: "#00897b",
  logic: "#1565c0",
  rules: "#f57c00",
  ddl: "#0277bd",
  transaction: "#0277bd",
  import: "#2e7d32",
  custom: "#c2185b",
  action: "#c2185b",
  "s3-load": "#0277bd",
};

/** Fallback icons per node type when no transformType is set */
const nodeTypeFallbackIcons: Partial<Record<NodeType, string>> = {
  join: "merge_type",
  merge: "call_merge",
  filter: "filter_alt",
  aggregate: "functions",
  logic: "account_tree",
  rules: "rule",
  ddl: "table_chart",
  transaction: "sync_alt",
  import: "upload",
  custom: "code",
  action: "play_arrow",
  "s3-load": "cloud_download",
};

/** Transform — accent color and icon vary by node type and subtype */
function TransformFlowNodeComponent(props: PipelineNodeProps) {
  const { canvasNode } = props.data;

  const config = useMemo(() => {
    const subtype = canvasNode.config.transformType;
    const accentColor = nodeTypeColors[canvasNode.type] ?? "#00897b";

    let icon: string;
    let typeLabel: string;

    if (subtype && transformIcons[subtype]) {
      icon = transformIcons[subtype];
      typeLabel = subtype.replace(/-/g, " ");
    } else {
      icon = nodeTypeFallbackIcons[canvasNode.type] ?? "transform";
      typeLabel = canvasNode.type.replace(/-/g, " ");
    }

    return {
      icon,
      accentColor,
      typeLabel,
    };
  }, [canvasNode.config.transformType, canvasNode.type]);

  return <PipelineRectNode {...props} config={config} />;
}

export const TransformFlowNode = memo(TransformFlowNodeComponent);
