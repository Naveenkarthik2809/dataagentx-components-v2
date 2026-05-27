"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";

// ── Types ────────────────────────────────────────────────────────────────────

/** Defines a column in the rules table */
export interface RulesTableColumnDef {
  /** Unique key for this column (used as the field key in each row) */
  key: string;
  /** Display label for the column header */
  label: string;
  /** Column type: select renders a dropdown, text renders an input */
  type: "select" | "text";
  /** Options for select columns */
  options?: Array<{ label: string; value: string }>;
  /** Placeholder text */
  placeholder?: string;
  /** Whether this column should be populated with upstream column names */
  useUpstreamColumns?: boolean;
  /** Conditional visibility: only show this column when another column has a specific value */
  visibleWhen?: { column: string; value: string | string[] };
}

/** A single row in the rules table */
export interface RulesTableRow {
  id: string;
  [key: string]: string;
}

function newRow(): RulesTableRow {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
}

// ── Component ────────────────────────────────────────────────────────────────

interface RulesTableModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: string;
  columnDefs: RulesTableColumnDef[];
  rows: RulesTableRow[];
  /** Upstream columns available for column-type dropdowns */
  upstreamColumns?: Array<{ name: string; type?: string }>;
  onSave: (rows: RulesTableRow[]) => void;
}

export function RulesTableModal({
  open,
  onClose,
  title,
  icon = "table_chart",
  columnDefs,
  rows: initialRows,
  upstreamColumns = [],
  onSave,
}: RulesTableModalProps) {
  const [rows, setRows] = useState<RulesTableRow[]>(() =>
    initialRows.length > 0 ? [...initialRows] : [newRow()]
  );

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
  const updateRow = useCallback((id: string, key: string, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
  }, []);

  const handleSave = () => {
    // Filter out rows that have no meaningful data (all values empty except id)
    const validRows = rows.filter((r) => {
      const keys = Object.keys(r).filter((k) => k !== "id");
      return keys.some((k) => r[k]?.trim());
    });
    onSave(validRows);
    onClose();
  };

  const isColumnVisible = (colDef: RulesTableColumnDef, row: RulesTableRow): boolean => {
    if (!colDef.visibleWhen) return true;
    const { column, value } = colDef.visibleWhen;
    const rowValue = row[column] ?? "";
    if (Array.isArray(value)) return value.includes(rowValue);
    return rowValue === value;
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title={title}
      icon={icon}
      iconColor="text-primary"
      maxWidth="max-w-4xl"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-container-high border-b border-outline-variant">
              <th className="w-6 px-2 py-2.5" />
              {columnDefs.map((col) => (
                <th
                  key={col.key}
                  className="py-2.5 pr-3 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
              <th className="w-8 px-2 py-2.5" />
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

                {/* Dynamic columns */}
                {columnDefs.map((colDef) => {
                  const visible = isColumnVisible(colDef, row);
                  if (!visible) {
                    return <td key={colDef.key} className="py-2 pr-3 min-w-[120px]" />;
                  }

                  if (colDef.type === "select") {
                    const options = colDef.useUpstreamColumns
                      ? upstreamColumns.map((c) => ({ label: c.name, value: c.name }))
                      : (colDef.options ?? []);

                    return (
                      <td key={colDef.key} className="py-2 pr-3 min-w-[140px]">
                        <div className="relative">
                          <select
                            value={row[colDef.key] ?? ""}
                            onChange={(e) => updateRow(row.id, colDef.key, e.target.value)}
                            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none"
                          >
                            <option value="">{colDef.placeholder ?? "Choose value"}</option>
                            {options.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                          <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                        </div>
                      </td>
                    );
                  }

                  // text type
                  return (
                    <td key={colDef.key} className="py-2 pr-3 min-w-[140px]">
                      <input
                        type="text"
                        value={row[colDef.key] ?? ""}
                        onChange={(e) => updateRow(row.id, colDef.key, e.target.value)}
                        placeholder={colDef.placeholder ?? "Enter value"}
                        className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                      />
                    </td>
                  );
                })}

                {/* Remove button */}
                <td className="px-2 py-2">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    className="shrink-0 text-on-surface-variant/40 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
                    aria-label="Remove row"
                  >
                    <Icon name="close" size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom toolbar */}
      <div className="flex items-center px-4 py-2 border-t border-outline-variant/50">
        <button
          type="button"
          onClick={addRow}
          className="w-7 h-7 flex items-center justify-center rounded-full bg-primary text-on-primary hover:opacity-90 transition-opacity"
          aria-label="Add row"
        >
          <Icon name="add" size={16} />
        </button>
        <span className="ml-2 text-xs text-on-surface-variant">
          {rows.length} rule{rows.length !== 1 ? "s" : ""}
        </span>
      </div>
    </WorkspaceModal>
  );
}
