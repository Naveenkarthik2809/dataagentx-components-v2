"use client";

import { useCallback, useMemo } from "react";
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  addEdge,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  type OnEdgesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { mockId } from "@/lib/mock/generators/helpers";
import type {
  SourceTable,
  TargetTable,
  ColumnMapping,
} from "@/lib/mock/generators/connection-wizard";
import { SourceTableNode } from "./source-table-node";
import { TargetTableNode } from "./target-table-node";

// ── Types ───────────────────────────────────────────────────────────────────

interface MappingFlowProps {
  sourceTables: SourceTable[];
  targetTables: TargetTable[];
  mappings: ColumnMapping[];
  onMappingCreate: (mapping: ColumnMapping) => void;
  onMappingRemove: (mappingId: string) => void;
}

// ── Node Types (stable reference) ───────────────────────────────────────────

const nodeTypes: NodeTypes = {
  sourceTable: SourceTableNode,
  targetTable: TargetTableNode,
};

// ── Constants ───────────────────────────────────────────────────────────────

const SOURCE_X = 0;
const TARGET_X = 600;
const NODE_SPACING = 40;
const COLUMN_ROW_HEIGHT = 32;
const HEADER_HEIGHT = 40;

// ── MappingFlow ─────────────────────────────────────────────────────────────

export function MappingFlow({
  sourceTables,
  targetTables,
  mappings,
  onMappingCreate,
  onMappingRemove,
}: MappingFlowProps) {
  // Build initial nodes from source and target tables
  const initialNodes = useMemo(() => {
    const nodes: Node[] = [];
    let sourceY = 0;

    // Source table nodes (left side)
    for (const table of sourceTables) {
      const mappedColumnIds = mappings
        .filter((m) => m.sourceTableId === table.id)
        .map((m) => m.sourceColumnId);

      nodes.push({
        id: `source-${table.id}`,
        type: "sourceTable",
        position: { x: SOURCE_X, y: sourceY },
        data: {
          tableId: table.id,
          tableName: table.name,
          columns: table.columns,
          mappedColumnIds,
        },
      });

      sourceY +=
        HEADER_HEIGHT + table.columns.length * COLUMN_ROW_HEIGHT + NODE_SPACING;
    }

    // Target table nodes (right side)
    let targetY = 0;
    for (const table of targetTables) {
      nodes.push({
        id: `target-${table.id}`,
        type: "targetTable",
        position: { x: TARGET_X, y: targetY },
        data: {
          tableId: table.id,
          tableName: table.name,
          columns: table.columns,
        },
      });

      targetY +=
        HEADER_HEIGHT + table.columns.length * COLUMN_ROW_HEIGHT + NODE_SPACING;
    }

    return nodes;
  }, [sourceTables, targetTables, mappings]);

  // Build edges from existing mappings
  const initialEdges = useMemo(() => {
    return mappings.map((mapping): Edge => ({
      id: mapping.id,
      source: `source-${mapping.sourceTableId}`,
      sourceHandle: mapping.sourceColumnId,
      target: `target-${mapping.targetTableId}`,
      targetHandle: mapping.targetColumnId,
      type: "default",
      style: { stroke: "var(--color-primary)", strokeWidth: 2 },
    }));
  }, [mappings]);

  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Handle new connection (edge creation)
  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (!connection.sourceHandle || !connection.targetHandle) return;

      // Extract table IDs from node IDs (format: "source-{tableId}" / "target-{tableId}")
      const sourceTableId = connection.source.replace("source-", "");
      const targetTableId = connection.target.replace("target-", "");

      const newMapping: ColumnMapping = {
        id: mockId("map"),
        sourceColumnId: connection.sourceHandle,
        sourceTableId,
        targetColumnId: connection.targetHandle,
        targetTableId,
      };

      onMappingCreate(newMapping);

      // Also add the edge visually
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: newMapping.id,
            style: { stroke: "var(--color-primary)", strokeWidth: 2 },
          },
          eds
        )
      );
    },
    [onMappingCreate, setEdges]
  );

  // Handle edge deletion
  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      for (const change of changes) {
        if (change.type === "remove") {
          onMappingRemove(change.id);
        }
      }
      onEdgesChange(changes);
    },
    [onEdgesChange, onMappingRemove]
  );

  return (
    <div className="w-full h-[calc(100vh-20rem)] min-h-[400px] border-2 border-outline-variant/30 bg-surface-container">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={onConnect}
        fitView
        deleteKeyCode="Delete"
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
}
