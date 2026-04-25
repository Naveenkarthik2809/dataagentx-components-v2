"use client";

import { useRef, useState, useCallback, useMemo, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

const NODE_W = 220;
const NODE_HEADER_H = 32;
const NODE_ROW_H = 24;
const NODE_PAD = 8;

interface NodePos {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Simple grid layout for table nodes */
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
    return {
      id: t.id,
      name: t.name,
      x: 40 + col * gapX,
      y: 40 + row * (280 + gapY),
      w: NODE_W,
      h,
    };
  });
}

/** Get edge anchor points between two nodes */
function getEdgeAnchors(
  src: NodePos,
  tgt: NodePos,
): { x1: number; y1: number; x2: number; y2: number } {
  const srcCx = src.x + src.w / 2;
  const tgtCx = tgt.x + tgt.w / 2;
  const srcCy = src.y + src.h / 2;
  const tgtCy = tgt.y + tgt.h / 2;

  let x1: number, y1: number, x2: number, y2: number;

  // Determine best side to connect
  if (Math.abs(srcCx - tgtCx) > Math.abs(srcCy - tgtCy)) {
    // Horizontal connection
    if (srcCx < tgtCx) {
      x1 = src.x + src.w;
      y1 = srcCy;
      x2 = tgt.x;
      y2 = tgtCy;
    } else {
      x1 = src.x;
      y1 = srcCy;
      x2 = tgt.x + tgt.w;
      y2 = tgtCy;
    }
  } else {
    // Vertical connection
    if (srcCy < tgtCy) {
      x1 = srcCx;
      y1 = src.y + src.h;
      x2 = tgtCx;
      y2 = tgt.y;
    } else {
      x1 = srcCx;
      y1 = src.y;
      x2 = tgtCx;
      y2 = tgt.y + tgt.h;
    }
  }

  return { x1, y1, x2, y2 };
}

export function TopologyCanvas() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const relationships = useSemanticArchitectStore((s) => s.relationships);

  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const nodes = useMemo(() => layoutNodes(tables), [tables]);
  const nodeMap = useMemo(() => {
    const m = new Map<string, NodePos>();
    nodes.forEach((n) => m.set(n.name, n));
    return m;
  }, [nodes]);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);

  // Compute canvas size
  const canvasW = useMemo(() => {
    if (nodes.length === 0) return 800;
    return Math.max(...nodes.map((n) => n.x + n.w)) + 80;
  }, [nodes]);
  const canvasH = useMemo(() => {
    if (nodes.length === 0) return 600;
    return Math.max(...nodes.map((n) => n.y + n.h)) + 80;
  }, [nodes]);

  // Zoom
  const zoomIn = () => setScale((s) => Math.min(s + 0.2, 3));
  const zoomOut = () => setScale((s) => Math.max(s - 0.2, 0.3));

  // Mouse wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale((s) => Math.max(0.3, Math.min(3, s + delta)));
  }, []);

  // Pan handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    },
    [pan],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPanning) return;
      setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
    },
    [isPanning, panStart],
  );

  const handleMouseUp = useCallback(() => setIsPanning(false), []);

  // Fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  return (
    <div ref={containerRef} className="flex flex-col border border-outline-variant bg-surface-container-lowest">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-outline-variant px-4 py-2">
        <h2 className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
          Entity Relationship Topology
        </h2>
        <div className="flex items-center gap-1">
          <span className="mr-2 text-[length:var(--text-label-sm)] text-on-surface-variant">
            {Math.round(scale * 100)}%
          </span>
          <button type="button" onClick={zoomIn} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label="Zoom in">
            <Icon name="zoom_in" size={18} />
          </button>
          <button type="button" onClick={zoomOut} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label="Zoom out">
            <Icon name="zoom_out" size={18} />
          </button>
          <button type="button" onClick={toggleFullscreen} className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low" aria-label="Fullscreen">
            <Icon name={isFullscreen ? "fullscreen_exit" : "fullscreen"} size={18} />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div
        className="flex-1 overflow-hidden cursor-grab active:cursor-grabbing canvas-dot-grid"
        style={{ minHeight: isFullscreen ? "calc(100vh - 44px)" : 400 }}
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
            {/* SVG layer for edges */}
            <svg
              width={canvasW}
              height={canvasH}
              className="absolute inset-0"
              style={{ pointerEvents: "none" }}
            >
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="10"
                  markerHeight="7"
                  refX="9"
                  refY="3.5"
                  orient="auto"
                >
                  <polygon
                    points="0 0, 10 3.5, 0 7"
                    fill="var(--color-primary)"
                  />
                </marker>
              </defs>
              {relationships.map((rel) => {
                const src = nodeMap.get(rel.sourceEntity);
                const tgt = nodeMap.get(rel.targetEntity);
                if (!src || !tgt) return null;
                const { x1, y1, x2, y2 } = getEdgeAnchors(src, tgt);
                // Cubic bezier for smooth curves
                const mx = (x1 + x2) / 2;
                const my = (y1 + y2) / 2;
                const dx = Math.abs(x2 - x1) * 0.4;
                const dy = Math.abs(y2 - y1) * 0.4;
                const isHorizontal = Math.abs(x2 - x1) > Math.abs(y2 - y1);
                const cx1 = isHorizontal ? x1 + dx : x1;
                const cy1 = isHorizontal ? y1 : y1 + dy;
                const cx2 = isHorizontal ? x2 - dx : x2;
                const cy2 = isHorizontal ? y2 : y2 - dy;

                return (
                  <g key={rel.id}>
                    <path
                      d={`M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="var(--color-outline-variant)"
                      strokeWidth={2}
                      markerEnd="url(#arrowhead)"
                    />
                    {/* Cardinality label */}
                    <rect
                      x={mx - 16}
                      y={my - 10}
                      width={32}
                      height={20}
                      rx={2}
                      fill="var(--color-surface-container-high)"
                      stroke="var(--color-outline-variant)"
                      strokeWidth={1}
                    />
                    <text
                      x={mx}
                      y={my + 4}
                      textAnchor="middle"
                      className="fill-on-surface"
                      style={{ fontSize: 10, fontFamily: "var(--font-mono)" }}
                    >
                      {rel.cardinality}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Table nodes */}
            {nodes.map((node) => {
              const table = selectedTables.find((t) => t.id === node.id);
              if (!table) return null;
              // Check if this table has any relationships
              const hasRelation = relationships.some(
                (r) => r.sourceEntity === node.name || r.targetEntity === node.name,
              );
              return (
                <div
                  key={node.id}
                  className={`absolute border bg-surface shadow-brutalist select-none ${
                    hasRelation ? "border-primary" : "border-outline-variant"
                  }`}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                  }}
                >
                  {/* Header */}
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 ${
                      hasRelation
                        ? "bg-primary text-on-primary"
                        : "bg-surface-container-high text-on-surface"
                    }`}
                  >
                    <Icon name="table_chart" size={14} />
                    <span className="truncate font-label text-[length:var(--text-label-sm)]">
                      {table.name}
                    </span>
                  </div>
                  {/* Columns */}
                  <div className="px-3 py-1">
                    {table.columns.map((col) => (
                      <div
                        key={col.name}
                        className="flex items-center justify-between py-0.5 text-[length:var(--text-label-sm)]"
                      >
                        <span className="truncate text-on-surface">{col.name}</span>
                        <span className="ml-2 shrink-0 font-mono text-on-surface-variant" style={{ fontSize: 9 }}>
                          {col.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
