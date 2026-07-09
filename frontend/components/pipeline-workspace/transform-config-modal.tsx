"use client";

import React, { useState, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";

// ── Types ────────────────────────────────────────────────────────────────────

export interface TransformTableColumnDef {
  key: string;
  label: string;
  fieldType: "column-select" | "select" | "text";
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
}

export interface TransformConfigRow {
  id: string;
  [key: string]: unknown;
}

export interface TransformConfigValue {
  items: TransformConfigRow[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function genId(): string {
  return `tc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyRow(tableCols: TransformTableColumnDef[]): TransformConfigRow {
  const row: TransformConfigRow = { id: genId() };
  for (const col of tableCols) {
    row[col.key] = "";
  }
  return row;
}

// ── Modal Component ──────────────────────────────────────────────────────────

interface TransformConfigModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  tableColumns: TransformTableColumnDef[];
  columns: Array<{ name: string; type?: string }>;
  value: TransformConfigValue;
  onSave: (val: TransformConfigValue) => void;
  itemLabel: string;
}

export function TransformConfigModal({
  open,
  onClose,
  title,
  tableColumns,
  columns,
  value: initialValue,
  onSave,
  itemLabel,
}: TransformConfigModalProps) {
  const [rows, setRows] = useState<TransformConfigRow[]>(initialValue.items);

  useEffect(() => {
    if (open) {
      setRows(initialValue.items.length > 0 ? initialValue.items : [createEmptyRow(tableColumns)]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow(tableColumns)]);
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateCell = (rowId: string, key: string, value: unknown) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [key]: value } : r)),
    );
  };

  const handleSave = () => {
    onSave({ items: rows });
    onClose();
  };

  const renderCell = (row: TransformConfigRow, colDef: TransformTableColumnDef) => {
    const val = (row[colDef.key] as string) || "";

    switch (colDef.fieldType) {
      case "column-select":
        return (
          <select
            value={val}
            onChange={(e) => updateCell(row.id, colDef.key, e.target.value)}
            className="w-full border-0 bg-transparent px-2 py-1.5 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary rounded"
          >
            <option value="">{colDef.placeholder || "Select column"}</option>
            {columns.map((col) => (
              <option key={col.name} value={col.name}>{col.name}</option>
            ))}
          </select>
        );

      case "select":
        return (
          <select
            value={val}
            onChange={(e) => updateCell(row.id, colDef.key, e.target.value)}
            className="w-full border-0 bg-transparent px-2 py-1.5 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary rounded"
          >
            <option value="">Select...</option>
            {colDef.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        );

      case "text":
        return (
          <input
            type="text"
            value={val}
            onChange={(e) => updateCell(row.id, colDef.key, e.target.value)}
            placeholder={colDef.placeholder || ""}
            className="w-full border-0 bg-transparent px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:ring-1 focus:ring-primary rounded"
          />
        );

      default:
        return null;
    }
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title={title}
      icon="tune"
      iconColor="text-primary"
      maxWidth="max-w-4xl"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      <div className="flex-1 overflow-auto min-h-[300px]">
        {/* Table */}
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-surface-container-low border-b border-outline/30">
              {tableColumns.map((col) => (
                <th
                  key={col.key}
                  className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  {col.label}
                </th>
              ))}
              <th className="w-10 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-outline/20 hover:bg-surface-container-low/50">
                {tableColumns.map((colDef) => (
                  <td key={colDef.key} className="px-1 py-1">
                    {renderCell(row, colDef)}
                  </td>
                ))}
                <td className="px-2 py-1 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    className="p-1 text-on-surface-variant/50 hover:text-error rounded hover:bg-red-50 transition-colors"
                    aria-label="Remove row"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Add row button */}
        <div className="px-4 py-3">
          <button
            type="button"
            onClick={addRow}
            className="flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 font-medium"
          >
            <Icon name="add_circle" size={18} />
            Add {itemLabel}
          </button>
        </div>
      </div>
    </WorkspaceModal>
  );
}
