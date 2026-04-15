"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

interface LineageNode {
  id: string;
  label: string;
  type: "source" | "transform" | "model" | "destination";
  x: number;
  y: number;
}

interface LineageEdge {
  id: string;
  source: string;
  target: string;
}

const nodes: LineageNode[] = [
  { id: "l1", label: "PostgreSQL", type: "source", x: 50, y: 60 },
  { id: "l2", label: "MySQL", type: "source", x: 50, y: 200 },
  { id: "l3", label: "Kafka Stream", type: "source", x: 50, y: 340 },
  { id: "l4", label: "Normalize", type: "transform", x: 300, y: 60 },
  { id: "l5", label: "Deduplicate", type: "transform", x: 300, y: 200 },
  { id: "l6", label: "Enrich", type: "transform", x: 300, y: 340 },
  { id: "l7", label: "Users Model", type: "model", x: 550, y: 130 },
  { id: "l8", label: "Events Model", type: "model", x: 550, y: 280 },
  { id: "l9", label: "Snowflake", type: "destination", x: 800, y: 130 },
  { id: "l10", label: "BigQuery", type: "destination", x: 800, y: 280 },
];

const edges: LineageEdge[] = [
  { id: "le1", source: "l1", target: "l4" },
  { id: "le2", source: "l2", target: "l5" },
  { id: "le3", source: "l3", target: "l6" },
  { id: "le4", source: "l4", target: "l7" },
  { id: "le5", source: "l5", target: "l7" },
  { id: "le6", source: "l5", target: "l8" },
  { id: "le7", source: "l6", target: "l8" },
  { id: "le8", source: "l7", target: "l9" },
  { id: "le9", source: "l8", target: "l10" },
];

const nodeColors: Record<string, string> = {
  source: "border-l-4 border-primary",
  transform: "border-l-4 border-tertiary",
  model: "border-l-4 border-secondary",
  destination: "border-l-4 border-error",
};

const nodeIcons: Record<string, string> = {
  source: "database",
  transform: "transform",
  model: "schema",
  destination: "cloud_upload",
};

const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));

export default function LineagePage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Data Lineage
      </h1>

      <div className="canvas-dot-grid relative border border-outline-variant overflow-auto" style={{ minHeight: 460, minWidth: 960 }}>
        {/* SVG edges */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {edges.map((e) => {
            const src = nodeMap[e.source];
            const tgt = nodeMap[e.target];
            if (!src || !tgt) return null;
            const x1 = src.x + 160;
            const y1 = src.y + 24;
            const x2 = tgt.x;
            const y2 = tgt.y + 24;
            return (
              <line key={e.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--color-outline-variant)" strokeWidth="2" markerEnd="url(#arrowhead)" />
            );
          })}
          <defs>
            <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill="var(--color-outline-variant)" />
            </marker>
          </defs>
        </svg>

        {/* Nodes */}
        {nodes.map((node) => (
          <div
            key={node.id}
            className={`absolute bg-surface-container-lowest shadow-brutalist p-3 min-w-[160px] ${nodeColors[node.type]}`}
            style={{ left: node.x, top: node.y }}
          >
            <div className="flex items-center gap-2">
              <Icon name={nodeIcons[node.type]} size={16} className="text-on-surface-variant" />
              <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{node.label}</span>
            </div>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {node.type}
            </span>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex gap-6 mt-4">
        {(["source", "transform", "model", "destination"] as const).map((t) => (
          <div key={t} className="flex items-center gap-2">
            <Icon name={nodeIcons[t]} size={16} className="text-on-surface-variant" />
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
