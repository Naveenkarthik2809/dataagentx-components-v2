"use client";

import { useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { mockConnectors } from "@/lib/pipeline-workspace/mock/pipeline-builder-mock";
import type { ConnectorDef } from "@/lib/pipeline-workspace/types";

type PickerMode = "source" | "target";

const categoryLabels: Record<ConnectorDef["category"], string> = {
  table: "Table Connectors",
  file: "File Connectors",
  "semantic-model": "Semantic Models",
};

const filterOptions: { value: "all" | "table" | "file" | "semantic-model"; label: string }[] = [
  { value: "all", label: "All Types" },
  { value: "table", label: "Table" },
  { value: "file", label: "File" },
  { value: "semantic-model", label: "Semantic Models" },
];

export function SourceTargetPicker() {
  const [mode, setMode] = useState<PickerMode>("source");
  const [filterCategory, setFilterCategory] = useState<"all" | "table" | "file" | "semantic-model">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const { closeSidebar, addNode, nodes, toggleInspector } = useWorkspaceStore();

  const isSource = mode === "source";

  const filtered = mockConnectors.filter((c) => {
    if (filterCategory !== "all" && c.category !== filterCategory) return false;
    if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const grouped = (["table", "file", "semantic-model"] as const)
    .map((cat) => ({
      category: cat,
      label: categoryLabels[cat],
      connectors: filtered.filter((c) => c.category === cat),
    }))
    .filter((g) => g.connectors.length > 0);

  /** Immediately drop a node onto the canvas when a connector is clicked */
  const handleConnectorClick = useCallback(
    (connector: ConnectorDef) => {
      const nodeType = isSource ? "source-table" : "model";

      let position: { x: number; y: number };
      if (isSource) {
        const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) : 40;
        position = { x: 80, y: maxY + 80 };
      } else {
        const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 1240;
        const ys = nodes.map((n) => n.position.y);
        const midY = ys.length > 0 ? Math.round((Math.min(...ys) + Math.max(...ys)) / 2) : 180;
        position = { x: maxX, y: midY };
      }

      const config: Record<string, unknown> = {
        database: connector.name,
      };
      if (!isSource) {
        config.nodeMode = "input-only";
        config.materialization = "table";
        config.targetSchema = "staging";
      }

      const nodeId = addNode(nodeType, position, connector.name, config);
      closeSidebar();
      // Open inspector so user can configure the node after dropping
      toggleInspector(nodeId);
    },
    [isSource, nodes, addNode, closeSidebar, toggleInspector],
  );

  return (
    <div className="flex flex-col h-full overflow-x-hidden">
      {/* Source / Target toggle */}
      <div className="flex border-b border-outline-variant">
        <button
          type="button"
          onClick={() => setMode("source")}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
            mode === "source"
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
          }`}
        >
          <Icon name="database" size={16} />
          Source
        </button>
        <button
          type="button"
          onClick={() => setMode("target")}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
            mode === "target"
              ? "bg-secondary text-on-secondary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
          }`}
        >
          <Icon name="cloud_upload" size={16} />
          Target
        </button>
      </div>

      {/* Hint */}
      <div className="px-3 py-2 bg-surface-container-low border-b border-outline-variant">
        <p className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Click a connector to add it as a {isSource ? "source" : "target"} node. Configure details in the inspector after.
        </p>
      </div>

      {/* Filters */}
      <div className="p-3 space-y-3">
        <div className="flex gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as typeof filterCategory)}
            className="flex-1 border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface font-label focus:outline-none focus:border-primary"
            aria-label="Filter connector type"
          >
            {filterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Search…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant font-label focus:outline-none focus:border-primary"
            aria-label="Search connectors"
          />
        </div>

        {/* Connector grid */}
        {grouped.map((group) => (
          <div key={group.category}>
            <h3 className="font-headline text-[length:var(--text-label-md)] text-on-surface-variant uppercase tracking-widest mb-2">
              {group.label}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {group.connectors.map((connector) => (
                <button
                  key={connector.id}
                  type="button"
                  onClick={() => handleConnectorClick(connector)}
                  className="flex flex-col items-center gap-1 border border-outline-variant bg-surface-container-lowest p-2 transition-colors text-center min-w-0 hover:border-primary hover:bg-primary/10 active:scale-95"
                >
                  <Icon
                    name={connector.icon}
                    size={20}
                    className="text-on-surface-variant"
                  />
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface truncate w-full">
                    {connector.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}

        {grouped.length === 0 && (
          <p className="text-on-surface-variant text-[length:var(--text-body-sm)] text-center py-8">
            No connectors match your search.
          </p>
        )}
      </div>
    </div>
  );
}
