"use client";

import { Icon } from "@/components/ui/icon";
import type { DataSelectionRow } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface DataSelectionBuilderProps {
  rows: DataSelectionRow[];
  onChange: (rows: DataSelectionRow[]) => void;
  entities?: string[];
}

const modeTabs = [
  { key: "query-builder" as const, label: "QUERY BUILDER" },
  { key: "sql" as const, label: "SQL" },
  { key: "ai" as const, label: "✦ AI" },
];

export function DataSelectionBuilder({ rows, onChange, entities = [] }: DataSelectionBuilderProps) {
  const dataSelectionMode = useDomainModelerStore((s) => s.dataSelectionMode);
  const setDataSelectionMode = useDomainModelerStore((s) => s.setDataSelectionMode);

  const handleRowChange = (index: number, field: keyof Omit<DataSelectionRow, "id">, value: string) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const handleRemoveRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
  };

  const handleAddAttribute = () => {
    onChange([...rows, { id: mockId("dsr"), sourceEntity: "", attribute: "", alias: "" }]);
  };

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-on-surface-variant">
          Data Selection
        </h3>
        <div className="flex gap-1">
          {modeTabs.map((tab) => (
            <button key={tab.key} type="button" onClick={() => setDataSelectionMode(tab.key)}
              className={`px-3 py-1 text-sm rounded-full transition-colors ${
                dataSelectionMode === tab.key
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-on-surface-variant"
              }`}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-lg shadow-card p-4">
        {/* Column headers */}
        {rows.length > 0 && (
          <div className="flex items-center gap-2 mb-2 pl-10">
            <span className="flex-1 text-xs font-medium text-on-surface-variant">Source Entity</span>
            <span className="flex-1 text-xs font-medium text-on-surface-variant">Attribute</span>
            <span className="flex-1 text-xs font-medium text-on-surface-variant">Alias / Transformation</span>
            <div className="w-8" />
          </div>
        )}

        {/* Rows */}
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <div key={row.id} className="flex items-center gap-2">
              <Icon name="drag_indicator" className="text-on-surface-variant cursor-grab shrink-0" size={18} />
              <select value={row.sourceEntity} onChange={(e) => handleRowChange(index, "sourceEntity", e.target.value)}
                className="flex-1 bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none">
                <option value="">Select entity…</option>
                {entities.map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
              <select value={row.attribute} onChange={(e) => handleRowChange(index, "attribute", e.target.value)}
                className="flex-1 bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none">
                <option value="">Select…</option>
              </select>
              <input type="text" value={row.alias} onChange={(e) => handleRowChange(index, "alias", e.target.value)}
                placeholder="alias"
                className="flex-1 bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" />
              <button type="button" onClick={() => handleRemoveRow(index)} className="text-on-surface-variant hover:text-error shrink-0">
                <Icon name="delete_outline" size={18} />
              </button>
            </div>
          ))}
        </div>

        {/* Action links */}
        <div className="flex gap-4 mt-3 pt-3 border-t border-outline-variant/30">
          <button type="button" onClick={handleAddAttribute}
            className="flex items-center gap-1 text-primary text-sm font-medium">
            <Icon name="add" size={16} /> Add Attribute
          </button>
          <button type="button"
            className="flex items-center gap-1 text-on-surface-variant text-sm font-medium">
            <Icon name="filter_list" size={16} /> Add Filter
          </button>
        </div>
      </div>
    </div>
  );
}
