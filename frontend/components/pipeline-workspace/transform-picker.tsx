"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { TransformSubtype, NodeType } from "@/lib/pipeline-workspace/types";

interface TransformOption {
  key: string;
  label: string;
  icon: string;
  description: string;
  nodeType?: NodeType;
}

const transformOptions: TransformOption[] = [
  { key: "deduplication", label: "Deduplication", icon: "filter_list", description: "Remove duplicate rows based on a key column" },
  { key: "null-handling", label: "Null Handling", icon: "block", description: "Replace or drop null values" },
  { key: "join", label: "Join", icon: "merge_type", description: "Join two datasets on a key" },
  { key: "pii-masking", label: "PII Masking", icon: "shield", description: "Mask or hash sensitive data" },
  { key: "aggregate", label: "Aggregation", icon: "functions", description: "Group and aggregate data" },
  { key: "filter", label: "Filter", icon: "filter_alt", description: "Filter rows by condition" },
  { key: "type-casting", label: "Rename Columns", icon: "swap_horiz", description: "Rename or alias columns" },
  { key: "data-validation", label: "Type Cast", icon: "verified", description: "Convert column data types" },
  { key: "virtual-object", label: "Pivot", icon: "pivot_table_chart", description: "Pivot rows to columns", nodeType: "virtual-object" },
  { key: "custom-expression", label: "Unpivot", icon: "view_list", description: "Unpivot columns to rows" },
];

export function TransformPicker() {
  const [selected, setSelected] = useState<string | null>(null);
  const { addNode, closeSidebar, nodes } = useWorkspaceStore();

  const handleAdd = () => {
    if (!selected) return;
    const option = transformOptions.find((t) => t.key === selected);
    if (!option) return;

    const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) / 2 + 40 : 360;
    const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) + 80 : 120;
    const nodeType: NodeType = option.nodeType ?? "transform";

    addNode(nodeType, { x: maxX, y: maxY }, option.label, {
      transformType: selected as TransformSubtype,
      transformConfig: {},
    });
    closeSidebar();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Transform grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          {transformOptions.map((t) => {
            const isSelected = selected === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelected(t.key)}
                className={`flex items-start gap-3 p-3 border text-left transition-colors ${
                  isSelected
                    ? "border-tertiary bg-tertiary-container/20"
                    : "border-outline-variant hover:border-outline hover:bg-surface-container-high"
                }`}
              >
                <Icon name={t.icon} size={20} className={isSelected ? "text-tertiary" : "text-on-surface-variant"} />
                <div className="min-w-0">
                  <span className="font-headline text-sm text-on-surface block">{t.label}</span>
                  <span className="text-xs text-on-surface-variant block mt-0.5">{t.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-outline-variant">
        <button
          type="button"
          onClick={closeSidebar}
          className="px-4 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-high transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleAdd}
          disabled={!selected}
          className="px-4 py-2 text-sm font-medium bg-primary text-on-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Add Transform
        </button>
      </div>
    </div>
  );
}
