"use client";

import React, { useState, useEffect } from "react";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "@/components/pipeline-workspace/workspace-modal";
import { Icon } from "@/components/ui/icon";

export interface ScalarVarRow { id: string; variable: string; expression: string; }
export interface GridVarColumn { id: string; name: string; }
export interface GridVarDataRow { id: string; cells: Record<string, string>; }
export interface GridVarRow { id: string; variable: string; columns: GridVarColumn[]; dataRows: GridVarDataRow[]; }

export function newScalarRow(): ScalarVarRow {
  return { id: `s-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, variable: "", expression: "" };
}

export function newGridRow(): GridVarRow {
  const c1 = { id: `c-${Date.now()}-a`, name: "" };
  const c2 = { id: `c-${Date.now()}-b`, name: "" };
  return {
    id: `g-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,
    variable: "",
    columns: [c1, c2],
    dataRows: [{ id: `r-${Date.now()}-1`, cells: { [c1.id]: "", [c2.id]: "" } }],
  };
}

export function ScalarVariablesModal({ open, rows, onClose, onSave }: {
  open: boolean; rows: ScalarVarRow[];
  onClose: () => void; onSave: (rows: ScalarVarRow[]) => void;
}) {
  const [pending, setPending] = useState<ScalarVarRow[]>(() => rows.length > 0 ? [...rows] : [newScalarRow()]);
  useEffect(() => { if (open) setPending(rows.length > 0 ? [...rows] : [newScalarRow()]); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, field: keyof ScalarVarRow, val: string) =>
    setPending((prev) => prev.map((r) => r.id === id ? { ...r, [field]: val } : r));

  return (
    <WorkspaceModal open={open} onClose={onClose} title="Update Scalar Variables"
      icon="data_object" iconColor="text-primary" maxWidth="max-w-lg"
      footer={<><ModalCancelButton onClick={onClose} /><ModalPrimaryButton onClick={() => { onSave(pending.filter((r) => r.variable.trim())); onClose(); }} disabled={pending.every((r) => !r.variable.trim())}>Save</ModalPrimaryButton></>}>
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-[1fr_1fr_32px] gap-2 px-4 py-2.5 bg-surface-container-high border-b border-outline-variant sticky top-0">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Variable Name</span>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Expression / Value</span>
          <span />
        </div>
        <div className="divide-y divide-outline-variant/50">
          {pending.map((row) => (
            <div key={row.id} className="grid grid-cols-[1fr_1fr_32px] gap-2 px-4 py-2.5 items-center">
              <input value={row.variable} onChange={(e) => update(row.id, "variable", e.target.value)}
                placeholder="variable_name"
                className="border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
              <input value={row.expression} onChange={(e) => update(row.id, "expression", e.target.value)}
                placeholder="'value' or SQL expr"
                className="border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
              <button type="button" onClick={() => setPending((prev) => prev.filter((r) => r.id !== row.id))}
                className="p-1 text-on-surface-variant hover:text-error transition-colors">
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setPending((prev) => [...prev, newScalarRow()])}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors border-t border-dashed border-outline-variant">
          <Icon name="add" size={15} /> Add Variable
        </button>
      </div>
    </WorkspaceModal>
  );
}

export function GridVariablesModal({ open, rows, onClose, onSave }: {
  open: boolean; rows: GridVarRow[];
  onClose: () => void; onSave: (rows: GridVarRow[]) => void;
}) {
  const [pending, setPending] = useState<GridVarRow[]>(() => rows.length > 0 ? [...rows] : [newGridRow()]);
  useEffect(() => { if (open) setPending(rows.length > 0 ? [...rows] : [newGridRow()]); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,5)}`;

  const setVar = (tid: string, variable: string) =>
    setPending(prev => prev.map(t => t.id === tid ? { ...t, variable } : t));

  const addCol = (tid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const col = { id: uid("c"), name: "" };
      return { ...t, columns: [...t.columns, col], dataRows: t.dataRows.map(r => ({ ...r, cells: { ...r.cells, [col.id]: "" } })) };
    }));

  const updateCol = (tid: string, cid: string, name: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : { ...t, columns: t.columns.map(c => c.id === cid ? { ...c, name } : c) }));

  const removeCol = (tid: string, cid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const cells = (r: GridVarDataRow) => { const c = { ...r.cells }; delete c[cid]; return { ...r, cells: c }; };
      return { ...t, columns: t.columns.filter(c => c.id !== cid), dataRows: t.dataRows.map(cells) };
    }));

  const addDataRow = (tid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const cells: Record<string, string> = {};
      t.columns.forEach(c => { cells[c.id] = ""; });
      return { ...t, dataRows: [...t.dataRows, { id: uid("r"), cells }] };
    }));

  const updateCell = (tid: string, rid: string, cid: string, val: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : {
      ...t, dataRows: t.dataRows.map(r => r.id !== rid ? r : { ...r, cells: { ...r.cells, [cid]: val } })
    }));

  const removeDataRow = (tid: string, rid: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : { ...t, dataRows: t.dataRows.filter(r => r.id !== rid) }));

  const removeTable = (tid: string) => setPending(prev => prev.filter(t => t.id !== tid));

  return (
    <WorkspaceModal open={open} onClose={onClose} title="Update Grid Variables"
      icon="table_chart" iconColor="text-primary" maxWidth="max-w-xl"
      footer={<><ModalCancelButton onClick={onClose} /><ModalPrimaryButton onClick={() => { onSave(pending.filter(t => t.variable.trim())); onClose(); }} disabled={pending.every(t => !t.variable.trim())}>Save</ModalPrimaryButton></>}>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {pending.map((table, ti) => (
          <div key={table.id} className="border border-outline-variant bg-surface-container-lowest p-4 space-y-4">
            {/* Table header: variable name + delete */}
            <div className="flex items-center justify-between">
              <input
                value={table.variable}
                onChange={e => setVar(table.id, e.target.value)}
                placeholder={`Table ${ti + 1}`}
                className="font-medium text-sm text-on-surface bg-transparent border-b border-transparent hover:border-outline-variant focus:border-primary focus:outline-none px-0 py-0.5"
              />
              <button type="button" onClick={() => removeTable(table.id)}
                className="p-1 text-on-surface-variant hover:text-error transition-colors">
                <Icon name="close" size={14} />
              </button>
            </div>

            {/* Columns */}
            <div className="space-y-2">
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Columns</span>
              <div className="space-y-1.5">
                {table.columns.map(col => (
                  <div key={col.id} className="flex items-center gap-2">
                    <input
                      value={col.name}
                      onChange={e => updateCol(table.id, col.id, e.target.value)}
                      placeholder="Column name"
                      className="flex-1 border border-outline-variant bg-surface-container px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button type="button" onClick={() => removeCol(table.id, col.id)}
                      className="p-1 text-on-surface-variant hover:text-error transition-colors shrink-0">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => addCol(table.id)}
                className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
                <Icon name="add" size={15} /> Add column
              </button>
            </div>

            {/* Rows */}
            {table.columns.length > 0 && (
              <div className="space-y-2">
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Rows</span>
                {/* Column header labels */}
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${table.columns.length}, 1fr) 32px` }}>
                  {table.columns.map((col, ci) => (
                    <span key={col.id} className="text-xs text-on-surface-variant font-medium truncate">
                      {col.name || `Col ${ci + 1}`}
                    </span>
                  ))}
                  <span />
                </div>
                {/* Data rows */}
                {table.dataRows.map(row => (
                  <div key={row.id} className="grid gap-1.5 items-center" style={{ gridTemplateColumns: `repeat(${table.columns.length}, 1fr) 32px` }}>
                    {table.columns.map(col => (
                      <input key={col.id}
                        value={row.cells[col.id] ?? ""}
                        onChange={e => updateCell(table.id, row.id, col.id, e.target.value)}
                        className="border border-outline-variant bg-surface-container px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none min-w-0"
                      />
                    ))}
                    <button type="button" onClick={() => removeDataRow(table.id, row.id)}
                      className="p-1 text-on-surface-variant hover:text-error transition-colors shrink-0">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => addDataRow(table.id)}
                  className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
                  <Icon name="add" size={15} /> Add row
                </button>
              </div>
            )}
          </div>
        ))}

        {/* Add Table */}
        <button type="button" onClick={() => setPending(prev => [...prev, newGridRow()])}
          className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
          <Icon name="add" size={15} /> Add Table
        </button>
      </div>
    </WorkspaceModal>
  );
}
