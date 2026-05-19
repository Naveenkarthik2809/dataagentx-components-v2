"use client";

import React, { useState, useCallback, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import type { ColumnDef } from "@/lib/pipeline-workspace/types";

const COLUMN_TYPE_OPTIONS = [
  "VARCHAR", "CHAR", "TEXT",
  "INTEGER", "BIGINT", "SMALLINT",
  "DECIMAL", "FLOAT", "DOUBLE", "NUMBER",
  "BOOLEAN",
  "TIMESTAMP", "DATE", "TIME",
  "BINARY", "VARIANT", "OBJECT", "ARRAY",
  "UUID", "JSONB", "JSON",
];

interface ModalColumn extends ColumnDef {
  size: string;
  precision: string;
  defaultValue: string;
  notNull: boolean;
  unique: boolean;
  comment: string;
}

function toModalColumns(cols: ColumnDef[]): ModalColumn[] {
  return cols.map((c) => {
    const mc = c as ModalColumn;
    return {
      ...c,
      size: mc.size ?? "",
      precision: mc.precision ?? "",
      defaultValue: mc.defaultValue ?? "",
      notNull: mc.notNull ?? false,
      unique: mc.unique ?? false,
      comment: mc.comment ?? (c.description ?? ""),
    };
  });
}

export interface ColumnEditorModalProps {
  open: boolean;
  columns: ColumnDef[];
  onSave: (columns: ColumnDef[]) => void;
  onClose: () => void;
}

export function ColumnEditorModal({ open, columns, onSave, onClose }: ColumnEditorModalProps) {
  const [rows, setRows] = useState<ModalColumn[]>(() => toModalColumns(columns));
  const [editingNameIdx, setEditingNameIdx] = useState<number | null>(null);
  const [editingNameVal, setEditingNameVal] = useState("");
  const dragFromIdx = useRef<number | null>(null);

  React.useEffect(() => {
    if (open) {
      setRows(toModalColumns(columns));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const updateRow = useCallback(
    (idx: number, field: keyof ModalColumn, value: string | boolean) => {
      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
    },
    [],
  );

  const addRow = useCallback(() => {
    setRows((prev) => [
      ...prev,
      {
        name: "", type: "VARCHAR", nullable: true, isPii: false, selected: true,
        size: "", precision: "", defaultValue: "", notNull: false, unique: false, comment: "",
      },
    ]);
    setTimeout(() => {
      setEditingNameIdx((prev) => (prev === null ? rows.length : prev));
    }, 0);
    setEditingNameVal("");
  }, [rows.length]);

  const removeSelected = useCallback(() => {
    setRows((prev) => prev.filter((r) => !r.selected));
  }, []);

  const handleSave = useCallback(() => {
    const finalCols: ColumnDef[] = rows
      .filter((r) => r.name.trim())
      .map(({ size, precision, defaultValue, notNull, unique, comment, ...rest }) => ({
        ...rest,
        description: comment || undefined,
        ...(size ? { size } : {}),
        ...(precision ? { precision } : {}),
        ...(defaultValue ? { defaultValue } : {}),
        ...(notNull ? { notNull } : {}),
        ...(unique ? { unique } : {}),
      } as ColumnDef));
    onSave(finalCols);
    onClose();
  }, [rows, onSave, onClose]);

  const handleDragStart = (idx: number) => { dragFromIdx.current = idx; };
  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragFromIdx.current === null || dragFromIdx.current === idx) return;
    setRows((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragFromIdx.current!, 1);
      next.splice(idx, 0, moved);
      dragFromIdx.current = idx;
      return next;
    });
  };
  const handleDragEnd = () => { dragFromIdx.current = null; };

  const allSelected = rows.length > 0 && rows.every((r) => r.selected);
  const selectedCount = rows.filter((r) => r.selected).length;

  const totalCols = 10;

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title="Columns"
      icon="view_column"
      iconColor="text-primary"
      maxWidth="max-w-5xl"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-outline-variant bg-surface-container-low">
        <button
          type="button"
          onClick={addRow}
          className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-on-primary hover:opacity-90 transition-opacity"
          aria-label="Add column"
        >
          <Icon name="add" size={16} />
        </button>
        <button
          type="button"
          onClick={removeSelected}
          disabled={selectedCount === 0}
          className="w-7 h-7 rounded-full border border-outline-variant flex items-center justify-center text-on-surface-variant hover:border-primary hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Remove selected columns"
        >
          <Icon name="remove" size={16} />
        </button>
        {selectedCount > 0 && (
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            {selectedCount} selected
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-surface-container-high border-b border-outline-variant">
                {/* Drag */}
                <th className="w-6 px-2 py-2.5" />
                {/* Checkbox */}
                <th className="w-8 px-2 py-2.5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setRows((prev) => prev.map((r) => ({ ...r, selected: e.target.checked })))
                    }
                    className="w-4 h-4 accent-primary"
                  />
                </th>
                <Th>Column Name</Th>
                <Th>Data Type</Th>
                <Th>Precision</Th>
                <Th>Scale</Th>
                <Th>Default Value</Th>
                <Th>Not Null</Th>
                <Th>Unique</Th>
                <Th>Comment</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={totalCols}
                    className="px-4 py-8 text-center text-on-surface-variant font-body text-[length:var(--text-body-sm)]"
                  >
                    No columns yet. Click{" "}
                    <span className="text-primary font-medium">+</span> to add a column.
                  </td>
                </tr>
              )}
              {rows.map((row, idx) => (
                <tr
                  key={idx}
                  draggable
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDragEnd={handleDragEnd}
                  className="border-b border-outline-variant/50 hover:bg-surface-container-low transition-colors group"
                >
                  {/* Drag handle */}
                  <td className="px-2 py-2 cursor-grab text-on-surface-variant/30 group-hover:text-on-surface-variant transition-colors">
                    <Icon name="drag_indicator" size={16} />
                  </td>

                  {/* Checkbox */}
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={row.selected ?? false}
                      onChange={(e) => updateRow(idx, "selected", e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                  </td>

                  {/* Column Name */}
                  <td className="py-2 pr-3 min-w-[120px]">
                    {editingNameIdx === idx ? (
                      <input
                        autoFocus
                        type="text"
                        value={editingNameVal}
                        onChange={(e) => setEditingNameVal(e.target.value)}
                        onBlur={() => {
                          updateRow(idx, "name", editingNameVal);
                          setEditingNameIdx(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "Tab") {
                            updateRow(idx, "name", editingNameVal);
                            setEditingNameIdx(null);
                          }
                          if (e.key === "Escape") setEditingNameIdx(null);
                        }}
                        className="w-full border border-primary bg-surface-container-lowest px-2 py-1 text-sm text-on-surface focus:outline-none"
                      />
                    ) : (
                      <div
                        className="flex items-center gap-1.5 group/name cursor-pointer"
                        onClick={() => { setEditingNameIdx(idx); setEditingNameVal(row.name); }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { setEditingNameIdx(idx); setEditingNameVal(row.name); }
                        }}
                      >
                        <span className={`text-sm font-medium truncate max-w-[120px] ${row.name ? "text-primary" : "text-on-surface-variant"}`}>
                          {row.name || "Enter name..."}
                        </span>
                        <Icon name="edit" size={12} className="text-on-surface-variant opacity-0 group-hover/name:opacity-100 transition-opacity shrink-0" />
                      </div>
                    )}
                  </td>

                  {/* Data Type */}
                  <td className="py-2 pr-3">
                    <select
                      value={row.type}
                      onChange={(e) => updateRow(idx, "type", e.target.value)}
                      className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1 text-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      {COLUMN_TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </td>

                  {/* Precision */}
                  <td className="py-2 pr-3">
                    <InlineEditCell
                      value={row.size}
                      onChange={(v) => updateRow(idx, "size", v)}
                      placeholder="Enter value"
                    />
                  </td>

                  {/* Scale */}
                  <td className="py-2 pr-3">
                    <InlineEditCell
                      value={row.precision}
                      onChange={(v) => updateRow(idx, "precision", v)}
                      placeholder="Enter value"
                    />
                  </td>

                  {/* Default Value */}
                  <td className="py-2 pr-3">
                    <InlineEditCell
                      value={row.defaultValue}
                      onChange={(v) => updateRow(idx, "defaultValue", v)}
                      placeholder="Enter value"
                    />
                  </td>

                  {/* Not Null */}
                  <td className="py-2 pr-3">
                    <YesNoSelect
                      value={row.notNull}
                      onChange={(v) => updateRow(idx, "notNull", v)}
                    />
                  </td>

                  {/* Unique */}
                  <td className="py-2 pr-3">
                    <YesNoSelect
                      value={row.unique}
                      onChange={(v) => updateRow(idx, "unique", v)}
                    />
                  </td>

                  {/* Comment */}
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      value={row.comment}
                      onChange={(e) => updateRow(idx, "comment", e.target.value)}
                      placeholder="Enter value"
                      className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none min-w-[100px]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      </div>
    </WorkspaceModal>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="py-2.5 pr-3 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant whitespace-nowrap">
      {children}
    </th>
  );
}

function InlineEditCell({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const commit = () => { onChange(draft); setEditing(false); };

  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Tab") commit(); if (e.key === "Escape") setEditing(false); }}
        className="w-full border border-primary bg-surface-container-lowest px-2 py-1 text-sm text-on-surface focus:outline-none"
      />
    );
  }

  return (
    <div
      className="flex items-center gap-1 group/cell cursor-pointer"
      onClick={() => { setDraft(value); setEditing(true); }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") { setDraft(value); setEditing(true); } }}
    >
      <span className={`text-sm truncate max-w-[90px] ${value ? "text-on-surface" : "text-on-surface-variant/50"}`}>
        {value || placeholder}
      </span>
      <Icon name="edit" size={12} className="text-on-surface-variant opacity-0 group-hover/cell:opacity-100 transition-opacity shrink-0" />
    </div>
  );
}

function YesNoSelect({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <span className={`text-sm font-medium ${value ? "text-primary" : "text-on-surface-variant"}`}>
        {value ? "Yes" : "No"}
      </span>
      <button
        type="button"
        onClick={() => onChange(!value)}
        className="text-on-surface-variant hover:text-primary transition-colors"
        aria-label="Toggle"
      >
        <Icon name="expand_more" size={16} />
      </button>
    </div>
  );
}
