"use client";

import { useCallback, useMemo, DragEvent, MouseEvent } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  canvasNodesToFlowNodes,
  canvasConnectionsToFlowEdges,
  flowNodeChangesToCanvasUpdates,
  flowEdgeChangesToCanvasUpdates,
} from "@/lib/pipeline-workspace/react-flow-adapter";
import type { NodeType } from "@/lib/pipeline-workspace/types";

// Custom node components
import { SourceFlowNode } from "./flow-nodes/source-flow-node";
import { SourceTableFlowNode } from "./flow-nodes/source-table-flow-node";
import { TransformFlowNode } from "./flow-nodes/transform-flow-node";
import { ModelFlowNode } from "./flow-nodes/model-flow-node";
import { VirtualObjectFlowNode } from "./flow-nodes/virtual-object-flow-node";
import { TestFlowNode } from "./flow-nodes/test-flow-node";
import { SnapshotFlowNode } from "./flow-nodes/snapshot-flow-node";
import { ExposureFlowNode } from "./flow-nodes/exposure-flow-node";
import { SemanticModelFlowNode } from "./flow-nodes/semantic-model-flow-node";
import { DomainModelFlowNode } from "./flow-nodes/domain-model-flow-node";
import { StartFlowNode } from "./flow-nodes/start-flow-node";

// Custom edge component
import { PipelineEdge } from "./flow-edges/pipeline-edge";

// ── Node & Edge Type Maps (stable references) ──────────────────────────────

const nodeTypes: NodeTypes = {
  pipelineSource: SourceFlowNode,
  pipelineSourceTable: SourceTableFlowNode,
  pipelineTransform: TransformFlowNode,
  pipelineModel: ModelFlowNode,
  pipelineVirtualObject: VirtualObjectFlowNode,
  pipelineTest: TestFlowNode,
  pipelineSnapshot: SnapshotFlowNode,
  pipelineExposure: ExposureFlowNode,
  pipelineSemanticModel: SemanticModelFlowNode,
  pipelineDomainModel: DomainModelFlowNode,
  pipelineStart: StartFlowNode,
};

const edgeTypes: EdgeTypes = {
  default: PipelineEdge,
};

// ── ReactFlowCanvas Component ───────────────────────────────────────────────

export function ReactFlowCanvas() {
  const { screenToFlowPosition } = useReactFlow();

  // Store state
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);
  const showMinimap = useWorkspaceStore((s) => s.showMinimap);

  // Store actions
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addConnection = useWorkspaceStore((s) => s.addConnection);
  const removeNode = useWorkspaceStore((s) => s.removeNode);
  const removeConnection = useWorkspaceStore((s) => s.removeConnection);
  const updateNodePosition = useWorkspaceStore((s) => s.updateNodePosition);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const deselectAll = useWorkspaceStore((s) => s.deselectAll);
  const toggleAddNodeSidebar = useWorkspaceStore((s) => s.toggleAddNodeSidebar);

  // Convert store state to React Flow format
  const flowNodes = useMemo(() => canvasNodesToFlowNodes(nodes), [nodes]);
  const flowEdges = useMemo(
    () => canvasConnectionsToFlowEdges(connections),
    [connections]
  );

  // ── onNodesChange: sync position/selection changes back to store ─────────

  const onNodesChange: OnNodesChange = useCallback(
    (changes) => {
      const updates = flowNodeChangesToCanvasUpdates(changes);

      for (const update of updates) {
        if (update.removed) {
          removeNode(update.id);
        } else if (update.position) {
          updateNodePosition(update.id, update.position);
        } else if (update.selected !== undefined) {
          // React Flow handles multi-select internally via shift-click/box selection.
          // We sync selection state back to the store.
          const currentNode = nodes.find((n) => n.id === update.id);
          if (currentNode && currentNode.selected !== update.selected) {
            if (update.selected) {
              selectNode(update.id, true);
            } else {
              // Deselect: update store directly
              useWorkspaceStore.setState((s) => {
                const next = new Set(s.selectedNodeIds);
                next.delete(update.id);
                return {
                  selectedNodeIds: next,
                  nodes: s.nodes.map((n) =>
                    n.id === update.id ? { ...n, selected: false } : n
                  ),
                };
              });
            }
          }
        }
      }
    },
    [removeNode, updateNodePosition, selectNode, nodes]
  );

  // ── onEdgesChange: sync edge removals back to store ──────────────────────

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      const updates = flowEdgeChangesToCanvasUpdates(changes);

      for (const update of updates) {
        if (update.removed) {
          removeConnection(update.id);
        }
      }
    },
    [removeConnection]
  );

  // ── onConnect: add connection with cycle detection ───────────────────────

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target) {
        addConnection(connection.source, connection.target);
      }
    },
    [addConnection]
  );

  // ── onDrop: drag-from-palette ────────────────────────────────────────────

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();

      const type = event.dataTransfer.getData("node-type") as NodeType;
      const label = event.dataTransfer.getData("node-label");

      if (!type) return;

      // Convert screen coordinates to canvas/flow coordinates
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode(type, { x: position.x, y: position.y }, label || type);
    },
    [screenToFlowPosition, addNode]
  );

  // ── Context menu handlers ────────────────────────────────────────────────

  const onNodeContextMenu = useCallback(
    (event: MouseEvent, node: { id: string }) => {
      event.preventDefault();
      // Open inspector on right-click instead of context menu
      selectNode(node.id);
      useWorkspaceStore.getState().toggleInspector(node.id);
    },
    [selectNode]
  );

  const onPaneContextMenu = useCallback(
    (event: MouseEvent | globalThis.MouseEvent) => {
      event.preventDefault();
      // No context menu on pane
    },
    []
  );

  // ── Pane click: deselect all and close context menu ──────────────────────

  const onPaneClick = useCallback(() => {
    deselectAll();
    useWorkspaceStore.getState().closeContextMenu();
  }, [deselectAll]);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="flex-1 h-full w-full relative" role="application" aria-label="Pipeline canvas">
      {/* Add Node floating button */}
      <button
        type="button"
        onClick={toggleAddNodeSidebar}
        className="absolute top-3 left-3 z-10 flex items-center justify-center w-8 h-8 rounded border border-outline-variant bg-surface-container-lowest/90 shadow-brutalist hover:bg-surface-container-high transition-colors"
        aria-label="Add node"
        title="Add node"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      </button>
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onNodeContextMenu={onNodeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onPaneClick={onPaneClick}
        selectionOnDrag
        selectNodesOnDrag
        multiSelectionKeyCode="Shift"
        deleteKeyCode="Delete"
        fitView
        proOptions={{ hideAttribution: true }}
      >
        {showMinimap && (
          <MiniMap
            nodeStrokeColor="var(--color-outline-variant)"
            nodeColor={(node) =>
              node.selected
                ? "var(--color-primary)"
                : "var(--color-surface-container-high)"
            }
            maskColor="rgba(0, 0, 0, 0.08)"
            className="!bg-surface-container-lowest/90 !border !border-outline-variant !shadow-brutalist"
          />
        )}
        <Controls
          className="!bg-surface-container-lowest/90 !border !border-outline-variant !shadow-brutalist"
          showInteractive={false}
        />
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={2}
          color="var(--color-outline)"
        />
      </ReactFlow>
    </div>
  );
}
