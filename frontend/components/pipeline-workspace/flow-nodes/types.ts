import type { NodeProps } from "@xyflow/react";
import type { CanvasNode } from "@/lib/pipeline-workspace/types";

export type PipelineNodeData = {
  canvasNode: CanvasNode;
};

export type PipelineNodeProps = NodeProps<PipelineNodeData>;
