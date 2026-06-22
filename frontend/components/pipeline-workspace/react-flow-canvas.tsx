"use client";

import { useCallback, useEffect, useMemo, useRef, useState, DragEvent, MouseEvent } from "react";
import { useTheme } from "next-themes";
import {
  ReactFlow,
  Controls,
  Background,
  BackgroundVariant,
  useReactFlow,
  applyNodeChanges,
  type Node,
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
import { RerouteFlowNode } from "./flow-nodes/reroute-flow-node";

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
  pipelineDestination: TransformFlowNode,
  reroute: RerouteFlowNode,
};

const edgeTypes: EdgeTypes = {
  default: PipelineEdge,
};

// ── ReactFlowCanvas Component ───────────────────────────────────────────────

export function ReactFlowCanvas() {
  const { screenToFlowPosition } = useReactFlow();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  // Store state
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  // Store actions
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addConnection = useWorkspaceStore((s) => s.addConnection);
  const removeNode = useWorkspaceStore((s) => s.removeNode);
  const removeConnection = useWorkspaceStore((s) => s.removeConnection);
  const updateNodePosition = useWorkspaceStore((s) => s.updateNodePosition);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const deselectAll = useWorkspaceStore((s) => s.deselectAll);

  // Convert store state to React Flow format
  const storeFlowNodes = useMemo(() => canvasNodesToFlowNodes(nodes), [nodes]);
  const flowEdges = useMemo(
    () => canvasConnectionsToFlowEdges(connections),
    [connections]
  );

  // Local state for smooth dragging — React Flow manages positions during drag,
  // and we only sync back to the Zustand store when the drag ends.
  const [flowNodes, setFlowNodes] = useState<Node[]>(storeFlowNodes);

  // Sync store → local state when store changes (e.g. node added/removed, external updates)
  useEffect(() => {
    setFlowNodes(storeFlowNodes);
  }, [storeFlowNodes]);

  // ── onNodesChange: handle drag locally, sync to store on drag end ────────

  const onNodesChange: OnNodesChange = useCallback(
    (changes) => {
      // Apply all changes locally for smooth rendering during drag
      setFlowNodes((nds) => applyNodeChanges(changes, nds) as Node[]);

      // Process non-position changes and drag-end events
      for (const change of changes) {
        switch (change.type) {
          case "position": {
            // Only sync to store when drag ends (dragging === false with a position)
            if (change.dragging === false && change.position) {
              updateNodePosition(change.id, {
                x: change.position.x,
                y: change.position.y,
              });
            }
            break;
          }
          case "select": {
            const currentNode = nodes.find((n) => n.id === change.id);
            if (currentNode && currentNode.selected !== change.selected) {
              if (change.selected) {
                selectNode(change.id, true);
              } else {
                useWorkspaceStore.setState((s) => {
                  const next = new Set(s.selectedNodeIds);
                  next.delete(change.id);
                  return {
                    selectedNodeIds: next,
                    nodes: s.nodes.map((n) =>
                      n.id === change.id ? { ...n, selected: false } : n
                    ),
                  };
                });
              }
            }
            break;
          }
          case "remove": {
            removeNode(change.id);
            break;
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
        addConnection(
          connection.source,
          connection.target,
          connection.sourceHandle ?? undefined,
          connection.targetHandle ?? undefined,
        );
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
      selectNode(node.id);
      // Show context menu at cursor position
      useWorkspaceStore.getState().openContextMenu(
        { x: event.clientX, y: event.clientY },
        "node",
        node.id,
      );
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

  // ── Cursor proximity dot effect ────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const cursorRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const DOT_GAP = 20;
    const DOT_SIZE = 1.2;
    const RADIUS = 120;
    const BASE_ALPHA = 0.15;
    const ACTIVE_ALPHA = 0.6;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
    };
    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cursor = cursorRef.current;

      for (let x = DOT_GAP; x < canvas.width; x += DOT_GAP) {
        for (let y = DOT_GAP; y < canvas.height; y += DOT_GAP) {
          let alpha = BASE_ALPHA;

          if (cursor) {
            const dx = x - cursor.x;
            const dy = y - cursor.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < RADIUS) {
              const t = 1 - dist / RADIUS;
              alpha = BASE_ALPHA + (ACTIVE_ALPHA - BASE_ALPHA) * t * t;
            }
          }

          ctx.beginPath();
          ctx.arc(x, y, DOT_SIZE, 0, Math.PI * 2);
          ctx.fillStyle = isDark ? `rgba(255, 255, 255, ${alpha})` : `rgba(0, 0, 0, ${alpha})`;
          ctx.fill();
        }
      }

      animFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      const rect = container.getBoundingClientRect();
      cursorRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const handleMouseLeave = () => {
      cursorRef.current = null;
    };

    container.addEventListener("mousemove", handleMouseMove);
    container.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      resizeObserver.disconnect();
      container.removeEventListener("mousemove", handleMouseMove);
      container.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [isDark]);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      ref={containerRef}
      className="flex-1 h-full w-full relative"
      role="application"
      aria-label="Pipeline canvas"
    >
      {/* Custom dot grid with cursor proximity effect */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-[1]" />  <ReactFlow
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
        connectionLineStyle={{ stroke: "#9e9e9e", strokeWidth: 1.5 }}
        selectionOnDrag
        selectNodesOnDrag
        multiSelectionKeyCode="Shift"
        deleteKeyCode="Delete"
        fitView
        fitViewOptions={{ maxZoom: 0.8, padding: 0.3 }}
        proOptions={{ hideAttribution: true }}
      >
        <Controls
          className="!bg-surface-container-lowest/90 !border !border-outline-variant/50 !shadow-card"
          showInteractive={false}
        />
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={0}
          color="transparent"
          style={{ backgroundColor: isDark ? "var(--color-surface)" : "var(--color-surface-container-low)" }}
        />
      </ReactFlow>
    </div>
  );
}
