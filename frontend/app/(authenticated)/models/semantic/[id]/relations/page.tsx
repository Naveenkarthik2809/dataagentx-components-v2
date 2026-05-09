"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type Relation,
  type Cardinality,
  type JoinType,
  type SemanticTable,
} from "@/stores/semantic-model-store";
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
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
  type EdgeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

const CARDINALITIES: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];
const JOIN_TYPES: { value: JoinType; label: string; icon: string }[] = [
  { value: "inner", label: "Inner Join", icon: "join_inner" },
  { value: "left", label: "Left Join", icon: "join_left" },
  { value: "right", label: "Right Join", icon: "join_right" },
];
const FALLBACK_ENTITIES = [
  { name: "Patient", icon: "person", columns: [{ name: "patient_id", type: "PK" }, { name: "first_name", type: "VARCHAR" }, { name: "date_of_birth", type: "DATE" }] },
  { name: "Encounter", icon: "medical_services", columns: [{ name: "encounter_id", type: "PK" }, { name: "patient_id", type: "FK" }, { name: "encounter_date", type: "DATETIME" }] },
  { name: "Provider", icon: "badge", columns: [{ name: "provider_id", type: "PK" }, { name: "provider_name", type: "VARCHAR" }, { name: "specialty_id", type: "FK" }] },
  { name: "Location", icon: "location_on", columns: [{ name: "location_id", type: "PK" }, { name: "location_name", type: "VARCHAR" }, { name: "region", type: "VARCHAR" }] },
];
const emptyForm = { sourceEntity: "", targetEntity: "", cardinality: "1:N" as Cardinality, primaryKey: "", foreignKey: "", joinType: "inner" as JoinType };

// ── Mini ER Diagram for sidebar ───────────────────────────────────────────────
const MINI_CARD_W = 120;
const MINI_COL_H = 18;
const MINI_HEADER_H = 28;
const MINI_EDGE_OFFSET = 20;

function miniCardHeight(colCount: number) {
  return MINI_HEADER_H + Math.min(colCount || 1, 5) * MINI_COL_H + 4;
}

function MiniTableNode({ data }: NodeProps) {
  const { name, columns, joinKeys: jk } = data as { name: string; columns: string[]; joinKeys: string[] };
  const joinKeys = new Set(jk);
  return (
    <div className="flex flex-col bg-white border border-[#c4c5d8] shadow-[2px_2px_0px_0px_rgba(99,102,241,0.1)]" style={{ width: MINI_CARD_W }}>
      <Handle type="target" position={Position.Left} style={{ width: 6, height: 6, background: "#6366F1", border: "2px solid white" }} />
      <Handle type="source" position={Position.Right} style={{ width: 6, height: 6, background: "#6366F1", border: "2px solid white" }} />
      <Handle type="target" position={Position.Top} style={{ width: 5, height: 5, background: "#6366F1", border: "2px solid white", opacity: 0.4 }} />
      <Handle type="source" position={Position.Bottom} style={{ width: 5, height: 5, background: "#6366F1", border: "2px solid white", opacity: 0.4 }} />
      <div className="flex items-center gap-1 px-2 bg-[#EEF0FF] border-b border-[#c4c5d8]" style={{ height: MINI_HEADER_H }}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, color: "#6366F1" }}>
          <rect x="3" y="3" width="18" height="18" rx="1" stroke="currentColor" strokeWidth="2" fill="none" />
          <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="2" />
          <line x1="9" y1="9" x2="9" y2="21" stroke="currentColor" strokeWidth="2" />
        </svg>
        <span style={{ fontWeight: 700, fontSize: 10, color: "#111827", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {(columns.length > 0 ? columns.slice(0, 5) : ["—"]).map((col) => {
          const isJoin = joinKeys.has(col);
          const isPk = col.endsWith("_id") || col === columns[0];
          return (
            <div key={col} style={{ display: "flex", alignItems: "center", gap: 4, padding: "0 8px", height: MINI_COL_H, borderBottom: "1px solid #f3f4f6", background: isJoin ? "#EEF2FF" : "transparent" }}>
              <span style={{ fontFamily: "monospace", fontSize: 9, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: isPk ? "#2563eb" : "#6b7280", fontWeight: isJoin ? 700 : 400 }}>{col}</span>
              {isJoin && <span style={{ fontFamily: "monospace", fontSize: 7, fontWeight: 700, color: "#818cf8", flexShrink: 0 }}>●</span>}
            </div>
          );
        })}
        {columns.length > 5 && (
          <div style={{ padding: "0 8px", height: MINI_COL_H, display: "flex", alignItems: "center", fontFamily: "monospace", fontSize: 8, color: "#9ca3af" }}>+{columns.length - 5} more</div>
        )}
      </div>
    </div>
  );
}

const MINI_NODE_TYPES = { tableNode: MiniTableNode };

function MiniRelationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd }: EdgeProps) {
  const { primaryKey, foreignKey, cardinality, color, edgeIndex = 0, totalEdges = 1 } = (data ?? {}) as { primaryKey: string; foreignKey: string; cardinality: string; color: string; edgeIndex: number; totalEdges: number };
  const totalSpread = (totalEdges - 1) * MINI_EDGE_OFFSET;
  const yOffset = edgeIndex * MINI_EDGE_OFFSET - totalSpread / 2;
  const adjSY = sourceY + yOffset;
  const adjTY = targetY + yOffset;
  const [edgePath, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY: adjSY, sourcePosition, targetX, targetY: adjTY, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />
      <EdgeLabelRenderer>
        {/* Cardinality badge + column names at midpoint */}
        <div style={{ position: "absolute", transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`, zIndex: 10, pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <div style={{ background: "white", border: `1px solid ${color}`, borderRadius: 2, padding: "1px 5px", fontSize: 8, fontFamily: "monospace", fontWeight: 700, color, whiteSpace: "nowrap", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>{cardinality}</div>
          {primaryKey && foreignKey && (
            <div style={{ background: "rgba(255,255,255,0.95)", border: `1px solid ${color}30`, borderRadius: 2, padding: "1px 4px", fontSize: 7, fontFamily: "monospace", color: "#6b7280", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 2 }}>
              <span style={{ color }}>{primaryKey}</span>
              <span style={{ color: "#9ca3af" }}>→</span>
              <span style={{ color }}>{foreignKey}</span>
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const MINI_EDGE_TYPES = { relationEdge: MiniRelationEdge };

function computeMiniLayout(tbls: SemanticTable[], canvasW = 380) {
  const n = tbls.length;
  if (n === 0) return [];
  const numCols = n <= 2 ? 1 : 2;
  return tbls.map((t, i) => {
    const cols = t.columns ?? [];
    const h = miniCardHeight(cols.length);
    const c = i % numCols;
    const r = Math.floor(i / numCols);
    const hSpacing = Math.max(MINI_CARD_W + 80, canvasW / numCols);
    const vSpacing = h + 50;
    return { id: t.id, x: (hSpacing - MINI_CARD_W) / 2 + c * hSpacing, y: r * vSpacing };
  });
}

function MiniERDiagram({ tables, relations }: { tables: SemanticTable[]; relations: Relation[] }) {
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  useEffect(() => {
    const nameToId = new Map(tables.map((t) => [t.name, t.id]));
    const positions = computeMiniLayout(tables);
    const newNodes: Node[] = tables.map((t, i) => {
      const cols = t.columns ?? [];
      const joinKeys = relations.flatMap((rel) => {
        const keys: string[] = [];
        if (rel.sourceEntity === t.name && rel.primaryKey) keys.push(rel.primaryKey);
        if (rel.targetEntity === t.name && rel.foreignKey) keys.push(rel.foreignKey);
        return keys;
      });
      return { id: t.id, type: "tableNode", position: positions[i] ?? { x: 0, y: 0 }, data: { name: t.name, columns: cols, joinKeys } };
    });
    const pairCount = new Map<string, number>();
    relations.forEach((rel) => { const s = nameToId.get(rel.sourceEntity); const t = nameToId.get(rel.targetEntity); if (s && t) { const k = `${s}||${t}`; pairCount.set(k, (pairCount.get(k) ?? 0) + 1); } });
    const pairIndex = new Map<string, number>();
    const newEdges: Edge[] = relations.flatMap((rel) => {
      const srcId = nameToId.get(rel.sourceEntity); const tgtId = nameToId.get(rel.targetEntity);
      if (!srcId || !tgtId) return [];
      const key = `${srcId}||${tgtId}`; const totalEdges = pairCount.get(key) ?? 1; const edgeIdx = pairIndex.get(key) ?? 0; pairIndex.set(key, edgeIdx + 1);
      const isMany = rel.cardinality === "1:N" || rel.cardinality === "N:M" || rel.cardinality === "N:1";
      const color = isMany ? "#8B5CF6" : "#6366F1";
      return [{ id: rel.id, source: srcId, target: tgtId, type: "relationEdge", animated: isMany, data: { primaryKey: rel.primaryKey, foreignKey: rel.foreignKey, cardinality: rel.cardinality, color, edgeIndex: edgeIdx, totalEdges }, style: { stroke: color, strokeWidth: 1.5 }, markerEnd: { type: MarkerType.ArrowClosed, color, width: 12, height: 12 } } as Edge];
    });
    setNodes(newNodes); setEdges(newEdges);
    setTimeout(() => fitView({ padding: 0.15, duration: 200 }), 50);
  }, [tables, relations, setNodes, setEdges, fitView]);

  return (
    <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} nodeTypes={MINI_NODE_TYPES} edgeTypes={MINI_EDGE_TYPES} fitView fitViewOptions={{ padding: 0.15 }} minZoom={0.2} maxZoom={1.5} nodesDraggable proOptions={{ hideAttribution: true }} style={{ background: "#FAFAFC" }}>
      <Background variant={BackgroundVariant.Dots} gap={16} size={0.5} color="#C4C5D8" style={{ opacity: 0.4 }} />
    </ReactFlow>
  );
}

function MiniERSection({ tables, relations }: { tables: SemanticTable[]; relations: Relation[] }) {
  return <ReactFlowProvider><MiniERDiagram tables={tables} relations={relations} /></ReactFlowProvider>;
}

export default function SemanticModelRelationsPage() {
  const params = useParams();
  const id = params.id as string;
  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addRelation = useSemanticModelStore((s) => s.addRelation);
  const updateRelation = useSemanticModelStore((s) => s.updateRelation);
  const removeRelation = useSemanticModelStore((s) => s.removeRelation);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isAdding, setIsAdding] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(340);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(340);

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    startWidthRef.current = sidebarWidth;
    const handleMouseMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const delta = startXRef.current - ev.clientX;
      setSidebarWidth(Math.max(250, Math.min(600, startWidthRef.current + delta)));
    };
    const handleMouseUp = () => {
      isDraggingRef.current = false;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [sidebarWidth]);

  useEffect(() => { const m = data.find((d) => d.id === id) ?? null; setSelected(m); }, [id, data, setSelected]);

  const model = selectedItem;
  const relations: Relation[] = modelRelations[id] ?? [];
  const tables: SemanticTable[] = modelTables[id] ?? [];
  const entities = useMemo(() => tables.length > 0 ? tables.map((t) => ({ name: t.name, icon: "table_chart", columns: [{ name: `${t.name}_id`, type: "PK" }, { name: `${t.name}_name`, type: "VARCHAR" }, { name: "created_at", type: "DATETIME" }] })) : FALLBACK_ENTITIES, [tables]);
  const entityNames = entities.map((e) => e.name);
  const getEntityColumns = (name: string) => entities.find((e) => e.name === name)?.columns ?? [];
  const sourceEntity = entities.find((e) => e.name === form.sourceEntity);
  const targetEntity = entities.find((e) => e.name === form.targetEntity);

  const resetForm = useCallback(() => { setForm(emptyForm); setSelectedId(null); setIsAdding(false); }, []);
  const handleSelect = useCallback((r: Relation) => { setSelectedId(r.id); setIsAdding(false); setForm({ sourceEntity: r.sourceEntity, targetEntity: r.targetEntity, cardinality: r.cardinality, primaryKey: r.primaryKey, foreignKey: r.foreignKey, joinType: r.joinType }); }, []);
  const handleAdd = useCallback(() => { setSelectedId(null); setIsAdding(true); setForm(emptyForm); }, []);
  const handleConfirm = useCallback(() => { if (!form.sourceEntity || !form.targetEntity) return; if (selectedId) updateRelation(id, selectedId, { ...form }); else addRelation(id, { id: `sm-rel-${Date.now()}`, ...form }); resetForm(); }, [id, selectedId, form, addRelation, updateRelation, resetForm]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;
  const showEditor = isAdding || selectedId !== null;

  return (
    <div className="flex h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
        <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">{model.name}</span>
          <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Relationships</h2>
          <button type="button" onClick={handleAdd} className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-sm uppercase tracking-wider">
            <Icon name="add" size={18} /> Add Relationship
          </button>
        </div>
        <div className="flex flex-col p-4 gap-2">
          {relations.map((r) => {
            const isActive = selectedId === r.id;
            return (
              <button key={r.id} type="button" onClick={() => handleSelect(r)} className={`flex flex-col text-left p-4 cursor-pointer relative transition-colors ${isActive ? "border border-primary bg-primary/5" : "border border-outline-variant/30 hover:border-outline-variant hover:bg-surface-container-low"}`}>
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                <span className={`font-headline ${isActive ? "font-bold" : "font-medium"} text-on-surface mb-1`}>{r.sourceEntity} <Icon name="arrow_forward" size={14} className="inline align-middle text-outline" /> {r.targetEntity}</span>
                <div className="flex items-center gap-2">
                  <span className="font-label text-[10px] uppercase bg-surface-container-high px-1.5 py-0.5 text-on-surface-variant border border-outline-variant/30">{r.cardinality}</span>
                  <span className="font-body text-xs text-on-surface-variant capitalize">{r.joinType} Join</span>
                </div>
              </button>
            );
          })}
          {relations.length === 0 && <div className="p-8 text-center"><Icon name="account_tree" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" /><p className="font-body text-xs text-on-surface-variant">No relationships defined</p></div>}
        </div>
      </aside>

      {/* Canvas */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto">
        {showEditor ? (
          <div className="p-8 md:p-12 max-w-5xl w-full flex flex-col gap-12">
            {/* Entity Visualizer */}
            <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.15)] flex flex-col md:flex-row items-stretch justify-between gap-8">
              <div className="flex-1 w-full border border-outline-variant/30 bg-surface-container-low p-6 relative">
                <div className="absolute -top-3 left-4 bg-primary text-on-primary px-2 py-0.5 font-label text-[10px] uppercase tracking-widest">Source</div>
                {sourceEntity ? (<><div className="flex items-center gap-3 mb-4"><div className="w-8 h-8 bg-primary/10 text-primary flex items-center justify-center"><Icon name={sourceEntity.icon} size={18} /></div><h3 className="font-headline text-xl font-bold">{sourceEntity.name}</h3></div><div className="flex flex-col">{sourceEntity.columns.map((c) => (<div key={c.name} className={`flex justify-between items-center py-2 border-b border-outline-variant/15 ${c.name === form.foreignKey ? "bg-primary/5 -mx-2 px-2" : ""}`}><span className={`font-body text-sm flex items-center gap-2 ${c.name === form.foreignKey ? "text-primary font-medium" : "text-on-surface-variant"}`}>{c.type === "PK" && <Icon name="key" size={16} />}{c.name === form.foreignKey && <Icon name="link" size={16} />}{c.name}</span><span className={`font-label text-[10px] uppercase px-1.5 py-0.5 ${c.type === "PK" ? "bg-surface-variant" : c.name === form.foreignKey ? "bg-primary text-on-primary" : "text-outline"}`}>{c.type === "PK" ? "PK" : c.name === form.foreignKey ? "FK" : c.type}</span></div>))}</div></>) : <div className="text-center py-8"><p className="font-body text-xs text-on-surface-variant">Select source entity</p></div>}
              </div>
              <div className="flex flex-col items-center justify-center shrink-0 w-32 relative"><div className="w-full h-0.5 bg-primary absolute top-1/2 -translate-y-1/2 z-0" /><div className="bg-surface-container-lowest px-4 py-2 border-2 border-primary z-10 font-headline font-bold text-primary flex flex-col items-center"><span>{form.cardinality}</span><Icon name="arrow_forward" size={16} className="mt-1" /></div></div>
              <div className="flex-1 w-full border border-outline-variant/30 bg-surface-container-low p-6 relative">
                <div className="absolute -top-3 left-4 bg-secondary text-on-secondary px-2 py-0.5 font-label text-[10px] uppercase tracking-widest">Target</div>
                {targetEntity ? (<><div className="flex items-center gap-3 mb-4"><div className="w-8 h-8 bg-secondary/10 text-secondary flex items-center justify-center"><Icon name={targetEntity.icon} size={18} /></div><h3 className="font-headline text-xl font-bold">{targetEntity.name}</h3></div><div className="flex flex-col">{targetEntity.columns.map((c) => (<div key={c.name} className={`flex justify-between items-center py-2 border-b border-outline-variant/15 ${c.name === form.foreignKey ? "bg-primary/5 -mx-2 px-2" : ""}`}><span className={`font-body text-sm flex items-center gap-2 ${c.name === form.foreignKey ? "text-primary font-medium" : "text-on-surface-variant"}`}>{c.type === "PK" && <Icon name="key" size={16} />}{c.name === form.foreignKey && <Icon name="link" size={16} />}{c.name}</span><span className={`font-label text-[10px] uppercase px-1.5 py-0.5 ${c.type === "PK" ? "bg-surface-variant" : c.name === form.foreignKey ? "bg-primary text-on-primary" : "text-outline"}`}>{c.type === "PK" ? "PK" : c.name === form.foreignKey ? "FK" : c.type}</span></div>))}</div></>) : <div className="text-center py-8"><p className="font-body text-xs text-on-surface-variant">Select target entity</p></div>}
              </div>
            </section>
            {/* Config Panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2"><Icon name="key" size={20} className="text-primary" /> Key Mapping</h3>
                <div className="flex flex-col gap-6">
                  <div><label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Source Entity</label><select value={form.sourceEntity} onChange={(e) => setForm((p) => ({ ...p, sourceEntity: e.target.value, primaryKey: "" }))} className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer"><option value="">Select...</option>{entityNames.map((e) => <option key={e} value={e}>{e}</option>)}</select></div>
                  <div><label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Primary Key</label><select value={form.primaryKey} onChange={(e) => setForm((p) => ({ ...p, primaryKey: e.target.value }))} className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer"><option value="">Select...</option>{getEntityColumns(form.sourceEntity).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></div>
                  <div><label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Target Entity</label><select value={form.targetEntity} onChange={(e) => setForm((p) => ({ ...p, targetEntity: e.target.value, foreignKey: "" }))} className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer"><option value="">Select...</option>{entityNames.map((e) => <option key={e} value={e}>{e}</option>)}</select></div>
                  <div><label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Foreign Key</label><select value={form.foreignKey} onChange={(e) => setForm((p) => ({ ...p, foreignKey: e.target.value }))} className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer"><option value="">Select...</option>{getEntityColumns(form.targetEntity).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></div>
                </div>
              </section>
              <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] flex flex-col gap-8">
                <div>
                  <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2"><Icon name="mediation" size={20} className="text-primary" /> Cardinality</h3>
                  <div><select value={form.cardinality} onChange={(e) => setForm((p) => ({ ...p, cardinality: e.target.value as Cardinality }))} className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">{CARDINALITIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                </div>
                <div>
                  <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2"><Icon name="join_inner" size={20} className="text-primary" /> Join Type</h3>
                  <div className="flex flex-wrap gap-3">{JOIN_TYPES.map((jt) => (<button key={jt.value} type="button" onClick={() => setForm((p) => ({ ...p, joinType: jt.value }))} className={`px-4 py-2 font-body text-sm font-medium transition-colors flex items-center gap-2 ${form.joinType === jt.value ? "bg-primary/10 border border-primary text-primary" : "border border-outline-variant/30 bg-surface-container-low text-on-surface hover:border-outline-variant"}`}><Icon name={jt.icon} size={18} />{jt.label}</button>))}</div>
                </div>
              </section>
            </div>
            <div className="flex justify-end gap-4 pt-8 pb-12 border-t border-outline-variant/15 mt-4">
              <button type="button" onClick={resetForm} className="px-6 py-2 border border-outline-variant text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors">Cancel</button>
              <button type="button" onClick={handleConfirm} className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 transition-all">{selectedId ? "Update" : "Confirm"} Relation</button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center h-full"><div className="text-center"><Icon name="account_tree" size={56} className="text-on-surface-variant/30 mb-4 mx-auto" /><p className="font-body text-lg text-on-surface-variant">Select a relationship or add a new one</p></div></div>
        )}
        </div>

        {/* Right: ER Diagram */}
        <aside className="shrink-0 border-l border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-hidden relative" style={{ width: sidebarWidth }}>
          {/* Drag handle with visible icon */}
          <div
            onMouseDown={handleDragStart}
            className="absolute left-0 top-0 bottom-0 w-4 cursor-col-resize z-20 flex items-center justify-center group"
            title="Drag to resize"
          >
            <div className="w-full h-full hover:bg-primary/10 active:bg-primary/20 transition-colors" />
            <div className="absolute left-0.5 top-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 text-gray-300 group-hover:text-primary transition-colors">
              <Icon name="drag_indicator" size={14} />
            </div>
          </div>
          <div className="px-4 py-2.5 border-b border-outline-variant/15 bg-[#f9fafb] shrink-0">
            <h3 className="font-label text-xs font-bold uppercase tracking-widest text-gray-800">Entity Relationship Topology</h3>
          </div>
          <div className="flex-1 min-h-0">
            {tables.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-on-surface-variant">
                <Icon name="schema" size={32} className="text-gray-300 mb-3" />
                <p className="text-xs">Complete Step 1 to see topology</p>
              </div>
            ) : (
              <MiniERSection tables={tables} relations={relations} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
