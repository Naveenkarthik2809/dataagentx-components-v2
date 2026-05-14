"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore, type Relation, type SemanticTable } from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import { getValidationSummary } from "@/lib/semantic-architect/validators";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useNodesState,
  useEdgesState,
  useReactFlow,
  useViewport,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
  type EdgeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

// ── ER Diagram constants ───────────────────────────────────────────────────────
const CARD_W = 188;
const COL_H = 22;
const HEADER_H = 40;
const FOOTER_H = 26;
const MAX_COLS = 8;

function cardHeight(columns: string[]) {
  return HEADER_H + Math.min(columns.length || 1, MAX_COLS) * COL_H + FOOTER_H;
}

function computeInitialLayout(tables: SemanticTable[], canvasW = 820, canvasH = 500) {
  const n = tables.length;
  if (n === 0) return [];
  const numCols = n === 1 ? 1 : n <= 4 ? 2 : 3;
  return tables.map((t, i) => {
    const cols = t.columns ?? [];
    const h = cardHeight(cols);
    const c = i % numCols;
    const r = Math.floor(i / numCols);
    const hSpacing = Math.max(CARD_W + 100, canvasW / numCols);
    const vSpacing = Math.max(h + 60, canvasH / Math.ceil(n / numCols));
    return {
      id: t.id,
      x: (hSpacing - CARD_W) / 2 + c * hSpacing,
      y: (vSpacing - h) / 2 + r * vSpacing,
    };
  });
}

// ── Custom TableNode ──────────────────────────────────────────────────────────
type TableNodeData = {
  name: string;
  columns: string[];
  columnCount: number;
  rows: string;
  joinKeys: string[];
};

function TableNode({ data }: NodeProps) {
  const { name, columns, columnCount, rows, joinKeys: jk } = data as TableNodeData;
  const joinKeys = new Set(jk);

  return (
    <div
      className="flex flex-col bg-white border border-[#c4c5d8] shadow-[3px_3px_0px_0px_rgba(99,102,241,0.15)]"
      style={{ width: CARD_W, fontFamily: "inherit" }}
    >
      <Handle type="target" position={Position.Left} style={{ width: 8, height: 8, background: "#6366F1", border: "2px solid white" }} />
      <Handle type="source" position={Position.Right} style={{ width: 8, height: 8, background: "#6366F1", border: "2px solid white" }} />
      <Handle type="target" position={Position.Top} style={{ width: 6, height: 6, background: "#6366F1", border: "2px solid white", opacity: 0.4 }} />
      <Handle type="source" position={Position.Bottom} style={{ width: 6, height: 6, background: "#6366F1", border: "2px solid white", opacity: 0.4 }} />

      {/* Header */}
      <div className="flex items-center gap-1.5 px-3 bg-[#EEF0FF] border-b border-[#c4c5d8]" style={{ height: HEADER_H }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, color: "#6366F1" }}>
          <rect x="3" y="3" width="18" height="18" rx="1" stroke="currentColor" strokeWidth="2" fill="none" />
          <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="2" />
          <line x1="3" y1="15" x2="21" y2="15" stroke="currentColor" strokeWidth="2" />
          <line x1="9" y1="9" x2="9" y2="21" stroke="currentColor" strokeWidth="2" />
        </svg>
        <span style={{ fontWeight: 700, fontSize: 12, color: "#111827", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
        <span style={{ fontSize: 9, color: "#6366F1", opacity: 0.7, flexShrink: 0 }}>{columnCount}c</span>
      </div>

      {/* Columns */}
      <div style={{ display: "flex", flexDirection: "column", background: "white" }}>
        {(columns.length > 0 ? columns : []).slice(0, MAX_COLS).map((col) => {
          const isPk = col === "id";
          const isFk = !isPk && col.endsWith("_id");
          const isJoin = joinKeys.has(col);
          const isDate = col.includes("date") || col.includes("_at");

          return (
            <div
              key={col}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "0 12px",
                height: COL_H,
                borderBottom: "1px solid #f3f4f6",
                background: isJoin ? "#EEF2FF" : "transparent",
              }}
            >
              {isPk ? (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : isFk ? (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : isDate ? (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke="#38bdf8" strokeWidth="2" />
                  <line x1="16" y1="2" x2="16" y2="6" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
                  <line x1="8" y1="2" x2="8" y2="6" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
                  <line x1="3" y1="10" x2="21" y2="10" stroke="#38bdf8" strokeWidth="2" />
                </svg>
              ) : (
                <div style={{ width: 8, height: 8, borderRadius: "50%", border: "1px solid #d1d5db", flexShrink: 0 }} />
              )}

              <span
                style={{
                  fontFamily: "monospace",
                  fontSize: 10,
                  flex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  color: isPk ? "#d97706" : isFk ? "#2563eb" : isJoin ? "#4f46e5" : "#6b7280",
                  fontWeight: isPk || isJoin ? 700 : 400,
                }}
              >
                {col}
              </span>

              {(isPk || isFk) && (
                <span style={{ fontFamily: "monospace", fontSize: 8, fontWeight: 700, color: isPk ? "#f59e0b" : "#60a5fa", flexShrink: 0 }}>
                  {isPk ? "PK" : "FK"}
                </span>
              )}
            </div>
          );
        })}

        {columns.length > MAX_COLS && (
          <div style={{ display: "flex", alignItems: "center", height: COL_H, padding: "0 12px", borderBottom: "1px solid #f3f4f6", fontFamily: "monospace", fontSize: 9, color: "#9ca3af" }}>
            +{columns.length - MAX_COLS} more columns
          </div>
        )}
        {columns.length === 0 && (
          <div style={{ display: "flex", alignItems: "center", height: COL_H, padding: "0 12px", fontFamily: "monospace", fontSize: 9, color: "#9ca3af" }}>
            {columnCount} columns
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: FOOTER_H, padding: "0 12px", background: "#f9fafb", borderTop: "1px solid #f3f4f6", fontFamily: "monospace", fontSize: 9, textTransform: "uppercase", color: "#9ca3af" }}>
        <span>{rows} rows</span>
        {joinKeys.size > 0 && <span style={{ color: "#818cf8" }}>{joinKeys.size} key{joinKeys.size > 1 ? "s" : ""}</span>}
      </div>
    </div>
  );
}

const NODE_TYPES = { tableNode: TableNode };

// ── Custom RelationEdge — shows column names at each end + cardinality at midpoint ──
type RelationEdgeData = {
  primaryKey: string;
  foreignKey: string;
  cardinality: string;
  color: string;
  edgeIndex: number;   // 0-based index within same source-target pair
  totalEdges: number;  // total edges between this source-target pair
};

const EDGE_OFFSET_STEP = 30; // px between parallel edges

function RelationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd }: EdgeProps) {
  const { primaryKey, foreignKey, cardinality, color, edgeIndex = 0, totalEdges = 1 } = (data ?? {}) as RelationEdgeData;

  // Spread parallel edges vertically around the centre line
  const totalSpread = (totalEdges - 1) * EDGE_OFFSET_STEP;
  const yOffset = edgeIndex * EDGE_OFFSET_STEP - totalSpread / 2;

  const adjSY = sourceY + yOffset;
  const adjTY = targetY + yOffset;

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX, sourceY: adjSY, sourcePosition,
    targetX, targetY: adjTY, targetPosition,
  });
  const goRight = targetX >= sourceX;

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />
      <EdgeLabelRenderer>
        {/* Cardinality badge at midpoint */}
        <div style={{ position: "absolute", transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`, zIndex: 10, pointerEvents: "all" }}>
          <div style={{ background: "white", border: `1.5px solid ${color}`, borderRadius: 3, padding: "2px 7px", fontSize: 9, fontFamily: "monospace", fontWeight: 700, color, whiteSpace: "nowrap", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            {cardinality}
          </div>
        </div>
        {/* Source column label — ABOVE the line, anchored to the offset source point */}
        {primaryKey && (
          <div style={{ position: "absolute", transform: `translate(${goRight ? "6px" : "calc(-100% - 6px)"},-130%) translate(${sourceX}px,${adjSY}px)`, pointerEvents: "none" }}>
            <span style={{ fontSize: 8, fontFamily: "monospace", color, background: "rgba(255,255,255,0.95)", padding: "2px 5px", borderRadius: 2, whiteSpace: "nowrap", border: `1px solid ${color}50`, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
              {primaryKey}
            </span>
          </div>
        )}
        {/* Target column label — BELOW the line, anchored to the offset target point */}
        {foreignKey && (
          <div style={{ position: "absolute", transform: `translate(${goRight ? "calc(-100% - 6px)" : "6px"},30%) translate(${targetX}px,${adjTY}px)`, pointerEvents: "none" }}>
            <span style={{ fontSize: 8, fontFamily: "monospace", color, background: "rgba(255,255,255,0.95)", padding: "2px 5px", borderRadius: 2, whiteSpace: "nowrap", border: `1px solid ${color}50`, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
              {foreignKey}
            </span>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

const EDGE_TYPES = { relationEdge: RelationEdge };

// ── ERCanvas (inner — uses useReactFlow hooks) ─────────────────────────────────
interface ERCanvasProps {
  tables: SemanticTable[];
  relations: Relation[];
  isExpanded: boolean;
  onToggleExpand: () => void;
}

function ERCanvas({ tables, relations, isExpanded, onToggleExpand }: ERCanvasProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();

  const buildGraph = useCallback((tbls: SemanticTable[], rels: Relation[]) => {
    const nameToId = new Map(tbls.map((t) => [t.name, t.id]));
    const positions = computeInitialLayout(tbls);

    const newNodes: Node[] = tbls.map((t, i) => {
      const joinKeys = rels.flatMap((r) => {
        const keys: string[] = [];
        if (r.sourceEntity === t.name && r.primaryKey) keys.push(r.primaryKey);
        if (r.targetEntity === t.name && r.foreignKey) keys.push(r.foreignKey);
        return keys;
      });
      return {
        id: t.id,
        type: "tableNode",
        position: positions[i] ?? { x: 0, y: 0 },
        data: { name: t.name, columns: t.columns ?? [], columnCount: t.columnCount, rows: t.rows, joinKeys },
      };
    });

    // Pre-count edges per node pair so we can spread parallels apart
    const pairCount = new Map<string, number>();
    rels.forEach((rel) => {
      const srcId = nameToId.get(rel.sourceEntity);
      const tgtId = nameToId.get(rel.targetEntity);
      if (!srcId || !tgtId) return;
      const key = `${srcId}||${tgtId}`;
      pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
    });

    const pairIndex = new Map<string, number>();

    const newEdges: Edge[] = rels.flatMap((rel) => {
      const srcId = nameToId.get(rel.sourceEntity);
      const tgtId = nameToId.get(rel.targetEntity);
      if (!srcId || !tgtId) return [];
      const key = `${srcId}||${tgtId}`;
      const totalEdges = pairCount.get(key) ?? 1;
      const edgeIndex = pairIndex.get(key) ?? 0;
      pairIndex.set(key, edgeIndex + 1);

      const isMany = rel.cardinality === "1:N" || rel.cardinality === "N:M" || rel.cardinality === "N:1";
      const color = isMany ? "#8B5CF6" : "#6366F1";
      return [{
        id: rel.id,
        source: srcId,
        target: tgtId,
        type: "relationEdge",
        animated: isMany,
        data: { primaryKey: rel.primaryKey, foreignKey: rel.foreignKey, cardinality: rel.cardinality, color, edgeIndex, totalEdges },
        style: { stroke: color, strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      } as Edge];
    });

    return { newNodes, newEdges };
  }, []);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  useEffect(() => {
    const { newNodes, newEdges } = buildGraph(tables, relations);
    setNodes(newNodes);
    setEdges(newEdges);
    setTimeout(() => fitView({ padding: 0.18, duration: 300 }), 60);
  }, [tables, relations, buildGraph, setNodes, setEdges, fitView]);

  return (
    <section
      className={
        isExpanded
          ? "absolute inset-0 z-40 bg-white border border-[#c4c5d8] flex flex-col"
          : "xl:col-span-9 bg-white border border-[#c4c5d8] flex flex-col"
      }
      style={isExpanded ? {} : { height: 520 }}
    >
      {/* Toolbar */}
      <div className="border-b border-[#e5e7eb] px-4 py-2.5 flex justify-between items-center bg-[#f9fafb] shrink-0">
        <h2 className="font-label text-sm font-bold uppercase tracking-widest text-gray-800">
          Entity Relationship Topology
        </h2>
        <div className="flex items-center gap-1">
          <span className="font-mono text-[10px] text-gray-400 mr-2 select-none tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomIn({ duration: 200 })}
            title="Zoom In"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <Icon name="zoom_in" size={18} />
          </button>
          <button
            type="button"
            onClick={() => zoomOut({ duration: 200 })}
            title="Zoom Out"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <Icon name="zoom_out" size={18} />
          </button>
          <button
            type="button"
            onClick={() => fitView({ padding: 0.18, duration: 300 })}
            title="Fit to view"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <Icon name="filter_center_focus" size={18} />
          </button>
          <div className="w-px h-4 bg-gray-200 mx-1" />
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? "Exit expanded view" : "Expand"}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <Icon name={isExpanded ? "fullscreen_exit" : "fullscreen"} size={18} />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        {tables.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-8 bg-[#FAFAFC]">
            <Icon name="schema" size={48} className="text-gray-300 mb-4" />
            <p className="text-gray-400 text-sm">No tables configured. Complete Step 1 to see the topology.</p>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.15}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
            style={{ background: "#FAFAFC" }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1}
              color="#C4C5D8"
              style={{ opacity: 0.5 }}
            />
          </ReactFlow>
        )}
      </div>
    </section>
  );
}

function ERSection(props: ERCanvasProps) {
  return (
    <ReactFlowProvider>
      <ERCanvas {...props} />
    </ReactFlowProvider>
  );
}

// ── Data preview helpers ──────────────────────────────────────────────────────
const statusStyle: Record<string, string> = {
  Active: "bg-surface-container-high border border-outline-variant/50 text-on-surface",
  "At Risk": "bg-tertiary-fixed text-tertiary border border-tertiary-fixed-dim",
  Pending: "bg-surface-container-highest border border-outline-variant text-outline",
};

function generatePreviewRows(
  tables: Array<{ name: string; columns: string[] }>,
  count: number,
): Array<Record<string, string>> {
  if (tables.length === 0) return [];
  const base = tables[0];
  const cols = base.columns.length > 0 ? base.columns : ["id", "name", "status"];
  const statuses = ["Active", "At Risk", "Pending"];
  return Array.from({ length: count }, (_, i) => {
    const row: Record<string, string> = {};
    cols.forEach((col) => {
      if (col.endsWith("_id") || col === "id") row[col] = `${base.name.slice(0, 3).toUpperCase()}-${(10000 + i * 137 + 1).toString().padStart(5, "0")}`;
      else if (col.includes("date") || col.includes("_at")) row[col] = `2024-${String(((i * 3 + 1) % 12) + 1).padStart(2, "0")}-${String(((i * 7 + 4) % 28) + 1).padStart(2, "0")}`;
      else if (col.includes("amount") || col.includes("price") || col.includes("revenue") || col.includes("ltv")) row[col] = `$${(1000 + i * 1237.5).toFixed(2)}`;
      else if (col.includes("status") || col === "active") row[col] = statuses[i % statuses.length];
      else if (col.includes("score") || col.includes("probability") || col.includes("risk")) row[col] = (0.05 + (i * 0.17) % 0.95).toFixed(2);
      else if (col.includes("count") || col.includes("quantity") || col.includes("num")) row[col] = String(Math.floor(1 + (i * 13) % 99));
      else row[col] = `${col}_sample_${i + 1}`;
    });
    return row;
  });
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SemanticWizardValidationPage() {
  const router = useRouter();
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const wizardMode = useSemanticModelStore((s) => s.wizardMode);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const modelRules = useSemanticModelStore((s) => s.modelRules);
  const modelMetrics = useSemanticModelStore((s) => s.modelMetrics);
  const modelRls = useSemanticModelStore((s) => s.modelRls);
  const modelMasking = useSemanticModelStore((s) => s.modelMasking);

  const [isExpanded, setIsExpanded] = useState(false);
  const [previewSearch, setPreviewSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  useEffect(() => {
    if (!wizardActive || !id) return;
    ensureWizardModel();
    const model = useSemanticModelStore.getState().data.find((m) => m.id === id);
    if (model) setSelected(model);
  }, [id, wizardActive, ensureWizardModel, setSelected]);

  const model = selectedItem;
  const tables = modelTables[id] ?? [];
  const relations: Relation[] = modelRelations[id] ?? [];
  const mappings = modelMappings[id] ?? [];
  const rules = modelRules[id] ?? [];
  const metrics = modelMetrics[id] ?? [];
  const rlsRules = modelRls[id] ?? [];
  const masking = modelMasking[id] ?? [];

  // Compute validation summary using the validator
  const validationSummary = getValidationSummary({
    tables,
    mappings,
    relations,
    rules,
    metrics,
    rlsRules,
    masking,
  });

  const tablesCount = validationSummary.counts["Entities"] ?? 0;
  const mappingsCount = validationSummary.counts["Attribute Definition"] ?? 0;
  const relationsCount = validationSummary.counts["Relations"] ?? 0;
  const rulesCount = validationSummary.counts["Rules"] ?? 0;
  const metricsCount = validationSummary.counts["Metrics"] ?? 0;
  const securityCount = validationSummary.counts["Security"] ?? 0;
  const pendingSteps = validationSummary.pendingSteps;
  const allValid = pendingSteps.length === 0;

  // Step path mapping for navigation links
  const stepPaths: Record<number, string> = {
    1: "tables",
    2: "mapping",
    3: "relations",
    4: "rules",
    5: "metrics",
    6: "security",
  };

  const isEdit = wizardMode === "edit";
  const modeParam = isEdit ? `edit&id=${wizardModelId}` : "new";

  const navigateToStep = (step: number) => {
    const path = stepPaths[step];
    if (path) {
      router.push(`/models/semantic/${path}?mode=${modeParam}`);
    }
  };

  const previewRows = generatePreviewRows(tables.map((t) => ({ name: t.name, columns: t.columns ?? [] })), 10);
  const previewCols = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];
  const filteredData = previewRows.filter((r) =>
    !previewSearch || Object.values(r).some((v) => v.toLowerCase().includes(previewSearch.toLowerCase())),
  );
  const totalPages = Math.ceil(filteredData.length / pageSize);
  const pagedData = filteredData.slice((page - 1) * pageSize, page * pageSize);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    /* relative here so the expanded ER section (absolute inset-0 z-40) fills this area only
       — topbar and semantic sidebar are outside this div and won't be covered */
    <div className="relative flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={7} />
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-8 md:p-12 max-w-6xl mx-auto w-full flex flex-col gap-12">
          <div>
            <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tighter text-on-surface uppercase">
              Model Blueprint Preview
            </h1>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
            {/* ER Diagram — absolute inset-0 z-40 when expanded, stays inside this relative wrapper */}
            <ERSection
              tables={tables}
              relations={relations}
              isExpanded={isExpanded}
              onToggleExpand={() => setIsExpanded((v) => !v)}
            />

            {/* Validation Status + Model Statistics */}
            <section className="xl:col-span-3 flex flex-col gap-6">
              <div className="bg-surface-container-lowest border border-outline-variant/15 p-6 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-3 h-3 ${allValid ? "bg-[#008A00]" : "bg-outline"}`} />
                  <h3 className="font-headline font-bold uppercase tracking-wide text-sm">Validation Status</h3>
                </div>
                <p className="font-body text-2xl font-semibold mb-1 text-on-surface">{allValid ? "Passed" : "Pending"}</p>
                <p className="font-label text-xs text-on-surface-variant uppercase tracking-wider">
                  {allValid ? "0 Errors, 0 Warnings" : `${pendingSteps.length} step${pendingSteps.length !== 1 ? "s" : ""} need configuration`}
                </p>
              </div>

              {/* Pending Steps — navigation links to incomplete steps */}
              {pendingSteps.length > 0 && (
                <div className="bg-surface-container-lowest border border-outline-variant/15 flex flex-col">
                  <div className="border-b border-outline-variant/15 px-6 py-3 bg-surface-container-low">
                    <h3 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Pending Steps</h3>
                  </div>
                  <div className="p-4 flex flex-col gap-2">
                    {pendingSteps.map((ps) => (
                      <button
                        key={ps.step}
                        type="button"
                        onClick={() => navigateToStep(ps.step)}
                        className="flex items-center gap-3 px-3 py-2.5 border border-outline-variant/30 hover:bg-surface-container-low hover:border-primary/30 transition-colors group text-left w-full"
                      >
                        <span className="w-5 h-5 flex items-center justify-center bg-surface-container-high text-on-surface-variant font-headline font-bold text-[10px] shrink-0 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                          {ps.step}
                        </span>
                        <span className="font-label text-xs uppercase tracking-wider text-on-surface-variant group-hover:text-primary flex-1 transition-colors">
                          {ps.name}
                        </span>
                        <Icon name="arrow_forward" size={14} className="text-outline group-hover:text-primary transition-colors" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-surface-container-lowest border border-outline-variant/15 flex-1 flex flex-col">
                <div className="border-b border-outline-variant/15 px-6 py-3 bg-surface-container-low">
                  <h3 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Model Statistics</h3>
                </div>
                <div className="p-6 flex flex-col gap-5 flex-1 justify-center">
                  {[
                    { label: "Total Entities", value: tablesCount },
                    { label: "Mapped Columns", value: mappingsCount },
                    { label: "Relationships", value: relationsCount },
                    { label: "Validation Rules", value: rulesCount },
                    { label: "Computed Metrics", value: metricsCount },
                    { label: "Security Rules", value: securityCount },
                  ].map((stat, i) => (
                    <div key={stat.label} className={`flex justify-between items-end ${i < 5 ? "border-b border-outline-variant/15 pb-2" : ""}`}>
                      <span className="font-label text-xs uppercase tracking-wider text-outline">{stat.label}</span>
                      <span className={`font-display font-bold text-2xl ${stat.value === 0 ? "text-outline" : stat.label === "Computed Metrics" ? "text-primary" : "text-on-surface"}`}>
                        {stat.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Data Preview Table */}
            <section className="xl:col-span-12 bg-surface-container-lowest border border-outline-variant/15 flex flex-col mt-4">
              <div className="border-b border-outline-variant/15 p-4 flex flex-wrap justify-between items-center gap-4 bg-surface-container-low">
                <div className="flex items-center gap-4">
                  <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Synthesized Data Preview</h2>
                  <span className="bg-surface-container-highest px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface border border-outline-variant/30">
                    Limit: 100 Rows
                  </span>
                  <span className="bg-surface-container-highest px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface border border-outline-variant/30">
                    Seed: 8492A
                  </span>
                </div>
                <div className="flex gap-3">
                  <div className="relative flex items-center">
                    <Icon name="search" size={16} className="absolute left-3 text-outline" />
                    <input
                      type="text"
                      value={previewSearch}
                      onChange={(e) => { setPreviewSearch(e.target.value); setPage(1); }}
                      placeholder="QUERY PREVIEW..."
                      className="pl-9 pr-4 py-1.5 bg-surface text-sm font-label border-b-2 border-outline/30 focus:border-primary outline-none w-64 transition-colors placeholder:text-outline/50"
                    />
                  </div>
                  <button type="button" className="flex items-center gap-2 px-3 py-1.5 border border-outline-variant/50 text-sm font-label uppercase tracking-wide hover:bg-surface-container-high transition-colors">
                    <Icon name="filter_list" size={18} /> Filters
                  </button>
                  <button type="button" className="flex items-center gap-2 px-3 py-1.5 border border-outline-variant/50 text-sm font-label uppercase tracking-wide hover:bg-surface-container-high transition-colors">
                    <Icon name="view_column" size={18} /> Columns
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                {previewCols.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant">
                    <Icon name="table_view" size={40} className="mb-3" />
                    <p className="font-body text-sm">Select tables in Step 1 to see synthesized data preview.</p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse whitespace-nowrap">
                    <thead>
                      <tr className="bg-surface border-b-2 border-on-surface">
                        {previewCols.map((col, i) => (
                          <th
                            key={col}
                            className={`px-4 py-3 font-label text-xs font-bold uppercase tracking-wider ${
                              i === 0 ? "sticky left-0 bg-surface z-10 border-r border-outline-variant/15 text-on-surface" : "text-outline-variant"
                            }`}
                          >
                            {col.replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="font-body text-sm text-on-surface divide-y divide-outline-variant/15">
                      {pagedData.map((row, ri) => (
                        <tr key={ri} className="hover:bg-surface-container-low transition-colors group">
                          {previewCols.map((col, ci) => (
                            <td
                              key={col}
                              className={`px-4 py-3 ${
                                ci === 0
                                  ? "font-mono text-xs text-outline sticky left-0 bg-surface-container-lowest group-hover:bg-surface-container-low border-r border-outline-variant/15"
                                  : col.includes("status") || col === "active"
                                  ? ""
                                  : "font-mono text-xs"
                              }`}
                            >
                              {col.includes("status") || col === "active" ? (
                                <span className={`inline-block px-2 py-0.5 text-[10px] font-label uppercase tracking-widest ${statusStyle[row[col]] ?? "bg-surface-container-high text-on-surface"}`}>
                                  {row[col]}
                                </span>
                              ) : row[col]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="p-3 border-t border-outline-variant/15 flex justify-between items-center text-xs font-label text-outline bg-surface-container-low">
                <span>
                  Showing {filteredData.length > 0 ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filteredData.length)} of {filteredData.length} sample rows
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30"
                  >
                    <Icon name="chevron_left" size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30"
                  >
                    <Icon name="chevron_right" size={14} />
                  </button>
                </div>
              </div>
            </section>
          </div>

          <div className="h-24" />
        </div>
      </div>
    </div>
  );
}
