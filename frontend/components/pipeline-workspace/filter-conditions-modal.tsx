"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";

// ── Types ────────────────────────────────────────────────────────────────────

export interface FilterConditionRow {
  id: string;
  column: string;
  qualifier: string;
  comparator: string;
  value: string;
}

const QUALIFIERS = ["Is", "Not"];

const COMPARATORS = [
  { label: "Equal to", value: "eq" },
  { label: "Not Equal to", value: "neq" },
  { label: "Greater than", value: "gt" },
  { label: "Less than", value: "lt" },
  { label: "Greater than or equal to", value: "gte" },
  { label: "Less than or equal to", value: "lte" },
  { label: "Like", value: "like" },
  { label: "Null", value: "is_null" },
  { label: "Blank", value: "blank" },
  { label: "In", value: "in" },
  { label: "Not In", value: "not_in" },
  { label: "Contains", value: "contains" },
];

function newRow(): FilterConditionRow {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    column: "",
    qualifier: "Is",
    comparator: "",
    value: "",
  };
}

// ── Component ────────────────────────────────────────────────────────────────

interface FilterConditionsModalProps {
  open: boolean;
  onClose: () => void;
  rows: FilterConditionRow[];
  columns: Array<{ name: string; type?: string }>;
  onSave: (rows: FilterConditionRow[]) => void;
}

export function FilterConditionsModal({
  open,
  onClose,
  rows: initialRows,
  columns,
  onSave,
}: FilterConditionsModalProps) {
  const [rows, setRows] = useState<FilterConditionRow[]>(() =>
    initialRows.length > 0 ? [...initialRows] : [newRow()]
  );
  const [textMode, setTextMode] = useState(false);
  const [useGridVariable, setUseGridVariable] = useState(false);

  // Re-init rows when modal opens
  useEffect(() => {
    if (open) {
      setRows(initialRows.length > 0 ? [...initialRows] : [newRow()]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const addRow = useCallback(() => setRows((prev) => [...prev, newRow()]), []);
  const removeRow = useCallback((id: string) => {
    setRows((prev) => {
      const filtered = prev.filter((r) => r.id !== id);
      return filtered.length > 0 ? filtered : [newRow()];
    });
  }, []);
  const updateRow = useCallback((id: string, patch: Partial<FilterConditionRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const handleSave = () => {
    const validRows = rows.filter((r) => r.column && r.comparator);
    onSave(validRows.length > 0 ? validRows : []);
    onClose();
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title="Filter conditions"
      icon="filter_list"
      iconColor="text-primary"
      maxWidth="max-w-4xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUseGridVariable((v) => !v)}
              className={`relative w-10 h-5 rounded-full transition-colors ${useGridVariable ? "bg-primary" : "bg-outline/40"}`}
              aria-label="Toggle Use Grid Variable"
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${useGridVariable ? "translate-x-5 left-0.5" : "left-0.5"}`} />
            </button>
            <span className="text-sm text-on-surface-variant">Use Grid Variable</span>
          </div>
          <div className="flex items-center gap-2">
            <ModalCancelButton onClick={onClose} />
            <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
          </div>
        </div>
      }
    >
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-container-high border-b border-outline-variant">
              <th className="w-6 px-2 py-2.5" />
              <th className="w-8 px-2 py-2.5">
                <input type="checkbox" className="w-4 h-4 accent-primary" />
              </th>
              <Th>Input Column</Th>
              <Th>Qualifier</Th>
              <Th>Comparator</Th>
              <Th>Value</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-outline-variant/50 hover:bg-surface-container-low transition-colors group"
              >
                {/* drag handle */}
                <td className="px-2 py-2 cursor-grab text-on-surface-variant/30 group-hover:text-on-surface-variant transition-colors">
                  <Icon name="drag_indicator" size={16} />
                </td>

                {/* checkbox */}
                <td className="px-2 py-2">
                  <input type="checkbox" className="w-4 h-4 accent-primary" />
                </td>

                {/* Input Column */}
                <td className="py-2 pr-3 min-w-[160px]">
                  <div className="relative">
                    <select
                      value={row.column}
                      onChange={(e) => updateRow(row.id, { column: e.target.value })}
                      className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option value="">Choose value</option>
                      {columns.map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                    <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  </div>
                </td>

                {/* Qualifier */}
                <td className="py-2 pr-3 min-w-[100px]">
                  <div className="relative">
                    <select
                      value={row.qualifier}
                      onChange={(e) => updateRow(row.id, { qualifier: e.target.value })}
                      className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      {QUALIFIERS.map((q) => <option key={q} value={q}>{q}</option>)}
                    </select>
                    <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  </div>
                </td>

                {/* Comparator */}
                <td className="py-2 pr-3 min-w-[170px]">
                  <div className="relative">
                    <select
                      value={row.comparator}
                      onChange={(e) => updateRow(row.id, { comparator: e.target.value })}
                      className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option value="">Choose value</option>
                      {COMPARATORS.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                    <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  </div>
                </td>

                {/* Value */}
                <td className="py-2 pr-2 min-w-[140px]">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) => updateRow(row.id, { value: e.target.value })}
                      placeholder="Enter value"
                      disabled={row.comparator === "is_null" || row.comparator === "blank"}
                      className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      className="shrink-0 text-on-surface-variant/40 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
                      aria-label="Remove row"
                    >
                      <Icon name="close" size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-outline-variant/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={addRow}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-primary text-on-primary hover:opacity-90 transition-opacity"
            aria-label="Add row"
          >
            <Icon name="add" size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setRows((prev) => {
                const unchecked = prev.filter(() => true); // Remove checked rows if implemented
                return unchecked.length > 0 ? unchecked : [newRow()];
              });
            }}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-outline/20 text-on-surface-variant hover:bg-outline/30 transition-colors"
            aria-label="Remove selected rows"
          >
            <Icon name="remove" size={16} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTextMode((v) => !v)}
            className={`relative w-10 h-5 rounded-full transition-colors ${textMode ? "bg-primary" : "bg-outline/40"}`}
            aria-label="Toggle Text mode"
          >
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${textMode ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
          <span className="text-sm text-on-surface-variant">Text mode</span>
        </div>
      </div>
    </WorkspaceModal>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="py-2.5 pr-3 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant whitespace-nowrap">
      {children}
    </th>
  );
}
