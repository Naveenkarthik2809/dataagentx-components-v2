"use client";

import { useRef, useState, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

const NODE_W = 220;
const NODE_HEADER_H = 32;
const NODE_ROW_H = 24;
const NODE_PAD = 8;

type TopoTab = "hubs" | "links";

interface NodePos {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutNodes(
  tables: ReturnType<typeof useSemanticArchitectStore.getState>["tables"],
): NodePos[] {
  const selected = tables.filter((t) => t.selected);
  const cols = Math.max(2, Math.ceil(Math.sqrt(selected.length)));
  const gapX = 280;
  const gapY = 40;
  return selected.map((t, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const h = NODE_HEADER_H + t.columns.length * NODE_ROW_H + NODE_PAD * 2;
    return { id: t.id, name: t.name, x: 40 + col * gapX, y: 40 + row * (280 + gapY), w: NODE_W, h };
  });
}

function getEdgeAnchors(src: NodePos, tgt: NodePos) {
  const srcCx = src.x + src.w / 2;
  const tgtCx = tgt.x + tgt.w / 2;
  const srcCy = src.y + src.h / 2;
  const tgtCy = tgt.y + tgt.h / 2;
  let x1: number, y1: number, x2: number, y2: number;
  if (Math.abs(srcCx - tgtCx) > Math.abs(srcCy - tgtCy)) {
    if (srcCx < tgtCx) { x1 = src.x + src.w; y1 = srcCy; x2 = tgt.x; y2 = tgtCy; }
    else { x1 = src.x; y1 = srcCy; x2 = tgt.x + tgt.w; y2 = tgtCy; }
  } else {
    if (srcCy < tgtCy) { x1 = srcCx; y1 = src.y + src.h; x2 = tgtCx; y2 = tgt.y; }
    else { x1 = srcCx; y1 = src.y; x2 = tgtCx; y2 = tgt.y + tgt.h; }
  }
  return { x1, y1, x2, y2 };
}

export interface TopologyCanvasProps {
  expanded?: boolean;
  onToggleExpand?: () => void;
}

export function TopologyCanvas({ expanded, onToggleExpand }: TopologyCanvasProps) {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const relationships = useSemanticArchitectStore((s) => s.relationships);

  const [scale, setScale] = useState(0.85);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [tab, setTab] = useState<TopoTab>("hubs");

  const nodes = useMemo(() => layoutNodes(tables), [tables]);
  const nodeMap = useMemo(() => {
    const m = new Map<string, NodePos>();
    nodes.forEach((n) => m.set(n.name, n));
    return m;
  }, [nodes]);
  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);

  const canvasW = useMemo(() => nodes.length === 0 ? 800 : Math.max(...nodes.map((n) => n.x + n.w)) + 80, [nodes]);
  const canvasH = useMemo(() => nodes.length === 0 ? 400 : Math.max(...nodes.map((n) => n.y + n.h)) + 80, [nodes]);

  const zoomIn = () => setScale((s) => Math.min(s + 0.15, 3));
  const zoomOut = () => setScale((s) => Math.max(s - 0.15, 0.2));

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setScale((s) => Math.max(0.2, Math.min(3, s + (e.deltaY > 0 ? -0.08 : 0.08))));
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  }, [isPanning, panStart]);

  const handleMouseUp = useCallback(() => setIsPanning(false), []);

  const canvasHeight = expanded ? "calc(100vh - var(--topbar-height) - 180px)" : "100%";

  /** Render the ER diagram canvas with nodes + arrows */
  const renderDiagram = () => (
    <div
      className="flex-1 overflow-hidden cursor-grab active:cursor-grabbing canvas-dot-grid"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {nodes.length === 0 ? (
        <div className="flex h-full items-center justify-center text-on-surface-variant">
          <p>No tables selected — go to Step 1</p>
        </div>
      ) : (
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transformOrigin: "0 0",
            width: canvasW,
            height: canvasH,
            position: "relative",
          }}
        >
          <svg width={canvasW} height={canvasH} className="absolute inset-0" style={{ pointerEvents: "none" }}>
            <defs>
              <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="var(--color-primary)" />
              </marker>
            </defs>
            {relationships.map((rel) => {
              const src = nodeMap.get(rel.sourceEntity);
              const tgt = nodeMap.get(rel.targetEntity);
              if (!src || !tgt) return null;
              const { x1, y1, x2, y2 } = getEdgeAnchors(src, tgt);
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              const dx = Math.abs(x2 - x1) * 0.4;
              const dy = Math.abs(y2 - y1) * 0.4;
              const isH = Math.abs(x2 - x1) > Math.abs(y2 - y1);
              return (
                <g key={rel.id}>
                  <path
                    d={`M ${x1} ${y1} C ${isH ? x1 + dx : x1} ${isH ? y1 : y1 + dy}, ${isH ? x2 - dx : x2} ${isH ? y2 : y2 - dy}, ${x2} ${y2}`}
                    fill="none" stroke="var(--color-outline-variant)" strokeWidth={2} markerEnd="url(#arrowhead)"
                  />
                  <rect x={mx - 16} y={my - 10} width={32} height={20} rx={2} fill="var(--color-surface-container-high)" stroke="var(--color-outline-variant)" strokeWidth={1} />
                  <text x={mx} y={my + 4} textAnchor="middle" className="fill-on-surface" style={{ fontSize: 10, fontFamily: "var(--font-mono)" }}>{rel.cardinality}</text>
                </g>
              );
            })}
          </svg>
          {nodes.map((node) => {
            const table = selectedTables.find((t) => t.id === node.id);
            if (!table) return null;
            const hasRel = relationships.some((r) => r.sourceEntity === node.name || r.targetEntity === node.name);
            return (
              <div key={node.id} className={`absolute border bg-surface shadow-brutalist select-none ${hasRel ? "border-primary" : "border-outline-variant"}`} style={{ left: node.x, top: node.y, width: node.w }}>
                <div className={`flex items-center gap-2 px-3 py-1.5 ${hasRel ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface"}`}>
                  <Icon name="table_chart" size={14} />
                  <span className="truncate font-label text-[length:var(--text-label-sm)]">{table.name}</span>
                </div>
                <div className="px-3 py-1">
                  {table.columns.map((col) => (
                    <div key={col.name} className="flex items-center justify-between py-0.5 text-[length:var(--text-label-sm)]">
                      <span className="truncate text-on-surface">{col.name}</span>
                      <span className="ml-2 shrink-0 font-mono text-on-surface-variant" style={{ fontSize: 9 }}>{col.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  /** Render the Links tab — relationship list view */
  const renderLinks = () => (
    <div className="flex-1 overflow-auto p-4">
      {relationships.length === 0 ? (
        <p className="py-8 text-center text-on-surface-variant">No relationships defined — go to Step 3</p>
      ) : (
        <div className="flex flex-col gap-2">
          {relationships.map((rel) => (
            <div key={rel.id} className="flex items-center gap-3 border border-outline-variant bg-surface p-3">
              <Icon name="table_chart" size={16} className="text-primary" />
              <span className="font-label text-on-surface">{rel.sourceEntity}</span>
              <div className="flex items-center gap-1">
                <span className="h-px w-6 bg-outline-variant" />
                <span className="bg-surface-container-high px-2 py-0.5 font-mono text-[length:var(--text-label-sm)] text-on-surface">{rel.cardinality}</span>
                <span className="h-px w-4 bg-outline-variant" />
                <Icon name="arrow_forward" size={14} className="text-primary" />
              </div>
              <span className="font-label text-on-surface">{rel.targetEntity}</span>
              <span className="ml-auto text-[length:var(--text-label-sm)] text-on-surface-variant">
                {rel.primaryKey} → {rel.foreignKey}
              </span>
              <span className="bg-primary/10 px-2 py-0.5 text-[length:var(--text-label-sm)] text-primary">{rel.joinType.toUpperCase()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col border border-outline-variant bg-surface-container-lowest" style={{ height: canvasHeight }}>
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-outline-variant px-4 py-2">
        <h2 className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
          Entity Relationship Topology
        </h2>
        <div className="flex items-center gap-1">
          <span className="mr-2 text-[length:var(--text-label-sm)] text-on-surface-variant">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={zoomIn} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label="Zoom in">
            <Icon name="zoom_in" size={18} />
          </button>
          <button type="button" onClick={zoomOut} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label="Zoom out">
            <Icon name="zoom_out" size={18} />
          </button>
          {onToggleExpand && (
            <button type="button" onClick={onToggleExpand} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label={expanded ? "Collapse" : "Expand"}>
              <Icon name={expanded ? "close_fullscreen" : "open_in_full"} size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-outline-variant px-4 py-2">
        {([
          { key: "hubs" as const, label: "Core Hubs" },
          { key: "links" as const, label: "Links" },
        ]).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              tab === t.key ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "hubs" && renderDiagram()}
      {tab === "links" && renderLinks()}
    </div>
  );
}
