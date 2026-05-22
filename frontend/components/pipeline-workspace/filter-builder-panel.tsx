"use client";

import React, { useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Types ────────────────────────────────────────────────────────────────────

export interface FilterRow {
  id: string;
  column: string;
  qualifier: string;
  comparator: string;
  value: string;
}

const QUALIFIERS = ["Is", "Not"];

const COMPARATORS = [
  { label: "Equal to", value: "eq" },
  { label: "Greater than", value: "gt" },
  { label: "Less than", value: "lt" },
  { label: "Greater than or equal to", value: "gte" },
  { label: "Less than or equal to", value: "lte" },
  { label: "Like", value: "like" },
  { label: "Null", value: "is_null" },
  { label: "Blank", value: "blank" },
  { label: "Similar to", value: "similar_to" },
  { label: "ILike", value: "ilike" },
];

function buildFilterString(rows: FilterRow[], combineWith = "And"): string {
  const joiner = ` ${combineWith.toUpperCase() === "OR" ? "OR" : "AND"} `;
  return rows
    .filter((r) => r.column && r.comparator)
    .map((r) => {
      const isNot = r.qualifier === "Not";
      const opMap: Record<string, [string, string]> = {
        // [Is op, Not op]
        eq:         ["=",            "!="],
        gt:         [">",            "<="],
        lt:         ["<",            ">="],
        gte:        [">=",           "<"],
        lte:        ["<=",           ">"],
        like:       ["LIKE",         "NOT LIKE"],
        ilike:      ["ILIKE",        "NOT ILIKE"],
        similar_to: ["SIMILAR TO",   "NOT SIMILAR TO"],
        is_null:    ["IS NULL",      "IS NOT NULL"],
        blank:      ["= ''",         "!= ''"],
      };
      const [isOp, notOp] = opMap[r.comparator] ?? ["=", "!="];
      const op = isNot ? notOp : isOp;
      const noValue = r.comparator === "is_null" || r.comparator === "blank";
      if (noValue) return `${r.column} ${op}`;
      return `${r.column} ${op} '${r.value}'`;
    })
    .join(joiner);
}

function newRow(): FilterRow {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    column: "",
    qualifier: "And",
    comparator: "",
    value: "",
  };
}

// ── Component ────────────────────────────────────────────────────────────────

export function FilterBuilderPanel() {
  const open = useWorkspaceStore((s) => s.filterBuilderOpen);
  const setFilterBuilderOpen = useWorkspaceStore((s) => s.setFilterBuilderOpen);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeIds.values().next().value as string | undefined);
  const node = useWorkspaceStore((s) => s.nodes.find((n) => n.id === selectedNodeId));
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);

  // Resolve columns from all possible storage locations:
  // 1. tableColumns — auto-fetched {name,type}[] from schema discovery
  // 2. dataSelection — comma-separated string typed/chosen by the user
  // 3. columns — generic {name,type}[] or comma-separated string
  const columns: { name: string; type?: string }[] = (() => {
    const cfg = node?.config as Record<string, unknown> | undefined;
    if (!cfg) return [];

    // Priority 1: auto-fetched column objects
    const tableColumns = cfg.tableColumns;
    if (Array.isArray(tableColumns) && tableColumns.length > 0) {
      return tableColumns as { name: string; type?: string }[];
    }

    // Priority 2: dataSelection text (comma-separated names)
    const dataSelection = cfg.dataSelection as string | undefined;
    if (dataSelection?.trim()) {
      return dataSelection.split(",").map((s) => ({ name: s.trim() })).filter((c) => c.name);
    }

    // Priority 3: generic columns field
    const rawColumns = cfg.columns;
    if (Array.isArray(rawColumns) && rawColumns.length > 0) {
      return (rawColumns as Array<unknown>).map((c) =>
        typeof c === "string" ? { name: c } : (c as { name: string; type?: string })
      );
    }
    if (typeof rawColumns === "string" && rawColumns.trim()) {
      return rawColumns.split(",").map((s) => ({ name: s.trim() })).filter((c) => c.name);
    }

    return [];
  })();

  // combineFilters from the wizard step 3 — controls how rows are joined (AND / OR)
  const configCombineFilters = ((node?.config as Record<string, unknown>)?.combineFilters as string) ?? "And";

  const [rows, setRows] = useState<FilterRow[]>(() => {
    const storedRows = (node?.config as Record<string, unknown>)?.dataSourceFilterRows as FilterRow[] | undefined;
    if (Array.isArray(storedRows) && storedRows.length > 0) return storedRows;
    return [newRow()];
  });

  // Re-initialise rows when modal opens — prefer stored structured rows over raw SQL string
  React.useEffect(() => {
    if (open) {
      const storedRows = (node?.config as Record<string, unknown>)?.dataSourceFilterRows as FilterRow[] | undefined;
      if (Array.isArray(storedRows) && storedRows.length > 0) {
        setRows(storedRows);
      } else {
        setRows([newRow()]);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const addRow = useCallback(() => setRows((prev) => [...prev, newRow()]), []);
  const removeRow = useCallback((id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }, []);
  const updateRow = useCallback((id: string, patch: Partial<FilterRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const handleSave = () => {
    if (!selectedNodeId) return;
    const validRows = rows.filter((r) => r.column && r.comparator);
    updateNodeConfig(selectedNodeId, {
      dataSourceFilter: buildFilterString(validRows, configCombineFilters),
      dataSourceFilterRows: validRows,
    });
    setFilterBuilderOpen(false);
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={() => setFilterBuilderOpen(false)}
      title="Data Source Filter"
      icon="filter_list"
      iconColor="text-primary"
      maxWidth="max-w-3xl"
      footer={
        <>
          <ModalCancelButton onClick={() => setFilterBuilderOpen(false)} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-container-high border-b border-outline-variant">
              {/* drag */}
              <th className="w-6 px-2 py-2.5" />
              {/* checkbox */}
              <th className="w-8 px-2 py-2.5">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-primary"
                  onChange={(e) =>
                    setRows((prev) => prev.map((r) => ({ ...r, _checked: e.target.checked })))
                  }
                />
              </th>
              <Th>Column</Th>
              <Th>Qualifier</Th>
              <Th>Comparator</Th>
              <Th>Value</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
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

                {/* Column */}
                <td className="py-2 pr-3 min-w-[140px]">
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
                <td className="py-2 pr-3 min-w-[110px]">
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
                      <option value="">Select…</option>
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
                    {/* per-row remove — appears on hover */}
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

            {/* Add row placeholder */}
            <tr>
              <td colSpan={6} className="px-3 py-0">
                <button
                  type="button"
                  onClick={addRow}
                  className="w-full flex items-center gap-2 px-2 py-2.5 text-on-surface-variant/60 hover:text-primary hover:bg-surface-container-low transition-colors border-b border-dashed border-outline-variant/40 group/add"
                >
                  <Icon name="add" size={16} className="group-hover/add:text-primary transition-colors" />
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
                    Add Row
                  </span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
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
