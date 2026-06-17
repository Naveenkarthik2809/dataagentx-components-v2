/**
 * React Flow Adapter — Converts between CanvasNode/CanvasConnection and React Flow Node/Edge types.
 * Provides bidirectional sync between the Zustand WorkspaceStore and React Flow's controlled state.
 */

import type { Node, Edge, NodeChange, EdgeChange } from "@xyflow/react";
import type { CanvasNode, CanvasConnection, NodeType } from "./types";
import type { PipelineNodeData } from "@/components/pipeline-workspace/flow-nodes/types";

// ── Node Type Mapping ───────────────────────────────────────────────────────

const NODE_TYPE_MAP: Record<NodeType, string> = {
  source: "pipelineSource",
  "source-table": "pipelineSourceTable",
  transform: "pipelineTransform",
  "transform-pipeline": "pipelineTransform",
  model: "pipelineModel",
  "virtual-object": "pipelineVirtualObject",
  test: "pipelineTest",
  snapshot: "pipelineSnapshot",
  exposure: "pipelineExposure",
  "semantic-model": "pipelineSemanticModel",
  "domain-model": "pipelineDomainModel",
  start: "pipelineStart",
  join: "pipelineTransform",
  merge: "pipelineTransform",
  filter: "pipelineTransform",
  aggregate: "pipelineTransform",
  logic: "pipelineTransform",
  rules: "pipelineTransform",
  ddl: "pipelineTransform",
  transaction: "pipelineTransform",
  import: "pipelineTransform",
  destination: "pipelineDestination",
  custom: "pipelineTransform",
  action: "pipelineTransform",
  "table-input": "pipelineSourceTable",
  "multi-table-input": "pipelineSourceTable",
  "table-output": "pipelineSourceTable",
  "rewrite-table": "pipelineSourceTable",
  "table-update": "pipelineSourceTable",
  "s3-load": "pipelineTransform",
  "mapping": "pipelineTransform",
  "ai-parser": "pipelineTransform",
  "files": "pipelineTransform",
  "vision-model": "pipelineTransform",
  reroute: "reroute",
};

/**
 * Subtype overrides — when a node's canvas type + config.subtype matches,
 * use the override ReactFlow node type instead of the default from NODE_TYPE_MAP.
 * Format: "canvasType:subtype" → ReactFlow node type
 */
const SUBTYPE_NODE_TYPE_OVERRIDES: Record<string, string> = {
  "logic:reroute": "reroute",
};

// ── CanvasNode[] → React Flow Node[] ────────────────────────────────────────

/**
 * Converts an array of CanvasNodes from the workspace store into
 * React Flow Node objects with the correct custom `type` string.
 */
export function canvasNodesToFlowNodes(
  nodes: CanvasNode[]
): Node<PipelineNodeData>[] {
  return nodes.map((node) => {
    let flowType = NODE_TYPE_MAP[node.type];
    const subtype = (node.config as Record<string, unknown>)?.subtype as string | undefined;
    if (subtype) {
      const overrideKey = `${node.type}:${subtype}`;
      if (SUBTYPE_NODE_TYPE_OVERRIDES[overrideKey]) {
        flowType = SUBTYPE_NODE_TYPE_OVERRIDES[overrideKey];
      }
    }
    return {
      id: node.id,
      type: flowType,
      position: { x: node.position.x, y: node.position.y },
      selected: node.selected,
      data: {
        canvasNode: node,
      },
      width: node.width,
      height: node.height,
    };
  });
}

// ── CanvasConnection[] → React Flow Edge[] ──────────────────────────────────

/**
 * Converts an array of CanvasConnections from the workspace store into
 * React Flow Edge objects with bezier edge type.
 */
export function canvasConnectionsToFlowEdges(
  connections: CanvasConnection[]
): Edge[] {
  return connections.map((connection) => ({
    id: connection.id,
    source: connection.sourceNodeId,
    target: connection.targetNodeId,
    sourceHandle: connection.sourceHandle,
    targetHandle: connection.targetHandle,
    type: "default",
    markerEnd: { type: "arrowclosed" as const },
  }));
}

// ── React Flow NodeChange[] → Canvas Updates ────────────────────────────────

export interface CanvasNodeUpdate {
  id: string;
  position?: { x: number; y: number };
  selected?: boolean;
  removed?: boolean;
}

/**
 * Translates React Flow NodeChange events (position drags, selection toggles,
 * and removals) into a list of updates to apply to the CanvasNode array.
 */
export function flowNodeChangesToCanvasUpdates(
  changes: NodeChange[]
): CanvasNodeUpdate[] {
  const updates: CanvasNodeUpdate[] = [];

  for (const change of changes) {
    switch (change.type) {
      case "position": {
        if (change.position) {
          updates.push({
            id: change.id,
            position: { x: change.position.x, y: change.position.y },
          });
        }
        break;
      }
      case "select": {
        updates.push({
          id: change.id,
          selected: change.selected,
        });
        break;
      }
      case "remove": {
        updates.push({
          id: change.id,
          removed: true,
        });
        break;
      }
      default:
        // Ignore dimensions, add, reset changes — handled elsewhere
        break;
    }
  }

  return updates;
}

// ── React Flow EdgeChange[] → Canvas Updates ────────────────────────────────

export interface CanvasEdgeUpdate {
  id: string;
  removed: boolean;
}

/**
 * Translates React Flow EdgeChange events (primarily removals) into a list
 * of updates to apply to the CanvasConnection array.
 */
export function flowEdgeChangesToCanvasUpdates(
  changes: EdgeChange[]
): CanvasEdgeUpdate[] {
  const updates: CanvasEdgeUpdate[] = [];

  for (const change of changes) {
    switch (change.type) {
      case "remove": {
        updates.push({
          id: change.id,
          removed: true,
        });
        break;
      }
      default:
        // Ignore select and other edge changes
        break;
    }
  }

  return updates;
}
