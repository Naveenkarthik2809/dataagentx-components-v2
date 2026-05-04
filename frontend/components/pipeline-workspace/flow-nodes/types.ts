import type { Node, NodeProps } from "@xyflow/react";
import type { CanvasNode } from "@/lib/pipeline-workspace/types";

export type PipelineNodeData = {
  canvasNode: CanvasNode;
};

/** xyflow v12 expects a full Node type (not just the data shape) as the generic. */
export type PipelineNode = Node<PipelineNodeData>;

export type PipelineNodeProps = NodeProps<PipelineNode>;
