"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { pipelineGraphNodes, pipelineGraphEdges } from "@/lib/mock/generators";

const nodeTypeColors: Record<string, string> = {
  source: "border-l-4 border-primary",
  transform: "border-l-4 border-tertiary",
  destination: "border-l-4 border-secondary",
  filter: "border-l-4 border-error",
  join: "border-l-4 border-on-surface-variant",
};

const nodeTypeIcons: Record<string, string> = {
  source: "database",
  transform: "transform",
  destination: "cloud_upload",
  filter: "filter_alt",
  join: "merge_type",
};

const toolbarItems = [
  { type: "source", icon: "database", label: "Source" },
  { type: "transform", icon: "transform", label: "Transform" },
  { type: "filter", icon: "filter_alt", label: "Filter" },
  { type: "join", icon: "merge_type", label: "Join" },
  { type: "destination", icon: "cloud_upload", label: "Destination" },
];

const nodeMap = Object.fromEntries(pipelineGraphNodes.map((n) => [n.id, n]));

export default function PipelineBuilderPage() {
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Pipeline Builder
      </h1>

      {/* Floating toolbar */}
      <div className="flex gap-2 mb-4 p-3 bg-surface-container-lowest shadow-brutalist inline-flex">
        {toolbarItems.map((item) => (
          <button
            key={item.type}
            type="button"
            className="flex items-center gap-1.5 px-3 py-2 bg-surface-container-low font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
          >
            <Icon name={item.icon} size={16} />
            {item.label}
          </button>
        ))}
      </div>

      {/* Canvas */}
      <div className="canvas-dot-grid relative border border-outline-variant overflow-auto" style={{ minHeight: 400, minWidth: 800 }}>
        {/* SVG edges */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {pipelineGraphEdges.map((e) => {
            const src = nodeMap[e.source];
            const tgt = nodeMap[e.target];
            if (!src || !tgt) return null;
            return (
              <line
                key={e.id}
                x1={src.x + 140}
                y1={src.y + 28}
                x2={tgt.x}
                y2={tgt.y + 28}
                stroke="var(--color-outline-variant)"
                strokeWidth="2"
                markerEnd="url(#builder-arrow)"
              />
            );
          })}
          <defs>
            <marker id="builder-arrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill="var(--color-outline-variant)" />
            </marker>
          </defs>
        </svg>

        {/* Nodes */}
        {pipelineGraphNodes.map((node) => (
          <button
            key={node.id}
            type="button"
            onClick={() => setSelectedNode(node.id === selectedNode ? null : node.id)}
            className={`absolute bg-surface-container-lowest shadow-brutalist p-3 min-w-[140px] cursor-move transition-transform hover:-translate-y-0.5 hover:translate-x-0.5 ${nodeTypeColors[node.type]} ${
              selectedNode === node.id ? "ring-2 ring-primary" : ""
            }`}
            style={{ left: node.x, top: node.y }}
          >
            <div className="flex items-center gap-2">
              <Icon name={nodeTypeIcons[node.type]} size={16} className="text-on-surface-variant" />
              <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{node.label}</span>
            </div>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {node.type}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
