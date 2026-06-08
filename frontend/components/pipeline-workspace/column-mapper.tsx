"use client";

import { useState, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";

interface MappingRow {
  id: string;
  sourceColumn: string;
  sourceType: string;
  destinationColumn: string;
  destinationType: string;
}

let rowCounter = 0;
function nextRowId() {
  return `row-${++rowCounter}`;
}

export function ColumnMapper() {
  const {
    columnMapperOpen, setColumnMapperOpen,
    columnMappings, setColumnMappings,
    columnMapperDestinations,
    loadType, setLoadType,
  } = useWorkspaceStore();

  // Available source columns come from the workspace mapping state
  const sourceColumns = columnMappings.map((m) => ({
    name: m.sourceColumn,
    type: m.sourceType,
  }));

  const destinationColumns = columnMapperDestinations.length > 0
    ? columnMapperDestinations
    : [];

  // Local draft — only the rows the user explicitly adds
  const [draft, setDraft] = useState<MappingRow[]>([]);

  // On open: restore previously saved mappings as rows (only mapped ones)
  useEffect(() => {
    if (columnMapperOpen) {
      const existing = columnMappings
        .filter((m) => m.mapped && m.sourceColumn)
        .map((m) => ({
          id: nextRowId(),
          sourceColumn: m.sourceColumn,
          sourceType: m.sourceType,
          destinationColumn: m.destinationColumn,
          destinationType: m.destinationType,
        }));
      setDraft(existing);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnMapperOpen]);

  const addRow = useCallback(() => {
    setDraft((prev) => [
      ...prev,
      { id: nextRowId(), sourceColumn: "", sourceType: "", destinationColumn: "", destinationType: "" },
    ]);
  }, []);

  const removeRow = useCallback((id: string) => {
    setDraft((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const updateSource = useCallback((id: string, sourceName: string) => {
    const col = sourceColumns.find((c) => c.name === sourceName);
    setDraft((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, sourceColumn: sourceName, sourceType: col?.type ?? "" }
          : r,
      ),
    );
  }, [sourceColumns]);

  const updateDestination = useCallback((id: string, destName: string) => {
    const col = destinationColumns.find((c) => c.name === destName);
    setDraft((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, destinationColumn: destName, destinationType: col?.type ?? "" }
          : r,
      ),
    );
  }, [destinationColumns]);

  const handleApply = useCallback(() => {
    // Rebuild the full columnMappings array: keep source columns that exist,
    // set mapped=true only for rows in draft that have both sides filled
    const newMappings = sourceColumns.map((src) => {
      const match = draft.find((r) => r.sourceColumn === src.name && r.destinationColumn);
      return {
        sourceColumn: src.name,
        sourceType: src.type,
        destinationColumn: match?.destinationColumn ?? "",
        destinationType: match?.destinationType ?? "",
        mapped: !!match?.destinationColumn,
      };
    });
    setColumnMappings(newMappings);
    setColumnMapperOpen(false);
  }, [sourceColumns, draft, setColumnMappings, setColumnMapperOpen]);

  if (!columnMapperOpen) return null;

  const mappedCount = draft.filter((r) => r.sourceColumn && r.destinationColumn).length;

  // Track which source/dest columns are already used in other rows
  const usedSources = new Set(draft.map((r) => r.sourceColumn).filter(Boolean));
  const usedDests = new Set(draft.map((r) => r.destinationColumn).filter(Boolean));

  return (
    <WorkspaceModal
      open={columnMapperOpen}
      onClose={() => setColumnMapperOpen(false)}
      title="Column Mapping"
      icon="swap_horiz"
      iconColor="text-primary"
      maxWidth="max-w-2xl"
      footer={
        <>
          <ModalCancelButton onClick={() => setColumnMapperOpen(false)} />
          <ModalPrimaryButton onClick={handleApply}>
            Apply Mapping
          </ModalPrimaryButton>
        </>
      }
    >
      {/* Stats + Load type bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-surface-container-low border-b border-outline-variant">
        <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-tertiary">
          <Icon name="check_circle" size={14} />
          {mappedCount} Mapped
        </span>
        <div className="flex items-center gap-2">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Load Type:
          </span>
          <select
            value={loadType}
            onChange={(e) => setLoadType(e.target.value as typeof loadType)}
            className="bg-surface-container-lowest border border-outline-variant px-2 py-1 text-sm text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="append">Append</option>
            <option value="overwrite">Overwrite</option>
            <option value="incremental">Incremental</option>
          </select>
        </div>
      </div>

      {/* Table header */}
      <div className="grid grid-cols-[1fr_32px_1fr_36px] gap-2 px-4 py-2 bg-surface-container-high border-b border-outline-variant sticky top-0 z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Source Column
        </span>
        <span />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Destination Column
        </span>
        <span />
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto">
        {draft.length === 0 ? (
          /* Empty fallback */
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center">
              <Icon name="swap_horiz" size={24} className="text-on-surface-variant" />
            </div>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              No mappings yet
            </p>
            <p className="text-sm text-on-surface-variant max-w-xs">
              Click <span className="font-medium text-primary">+ Add Mapping</span> below to map a source column to a destination column.
            </p>
          </div>
        ) : (
          draft.map((row) => {
            const availableSources = sourceColumns.filter(
              (s) => !usedSources.has(s.name) || s.name === row.sourceColumn,
            );
            const availableDests = destinationColumns.filter(
              (d) => !usedDests.has(d.name) || d.name === row.destinationColumn,
            );
            const isComplete = !!row.sourceColumn && !!row.destinationColumn;

            return (
              <div
                key={row.id}
                className={`grid grid-cols-[1fr_32px_1fr_36px] gap-2 px-4 py-2.5 border-b border-outline-variant/50 items-center transition-colors ${
                  isComplete ? "bg-surface-container-lowest" : "bg-surface-container-low/40"
                }`}
              >
                {/* Source dropdown */}
                <select
                  value={row.sourceColumn}
                  onChange={(e) => updateSource(row.id, e.target.value)}
                  className={`w-full border px-2 py-1.5 text-sm focus:border-primary focus:outline-none transition-colors ${
                    row.sourceColumn
                      ? "bg-surface-container-lowest border-outline-variant text-on-surface"
                      : "bg-surface-container-low border-outline-variant/50 text-on-surface-variant"
                  }`}
                >
                  <option value="">Select source column…</option>
                  {availableSources.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}{s.type ? ` (${s.type})` : ""}
                    </option>
                  ))}
                </select>

                {/* Arrow */}
                <div className="flex justify-center">
                  <Icon
                    name={isComplete ? "arrow_forward" : "remove"}
                    size={16}
                    className={isComplete ? "text-primary" : "text-on-surface-variant"}
                  />
                </div>

                {/* Destination dropdown */}
                <select
                  value={row.destinationColumn}
                  onChange={(e) => updateDestination(row.id, e.target.value)}
                  className={`w-full border px-2 py-1.5 text-sm focus:border-primary focus:outline-none transition-colors ${
                    row.destinationColumn
                      ? "bg-surface-container-lowest border-outline-variant text-on-surface"
                      : "bg-surface-container-low border-outline-variant/50 text-on-surface-variant"
                  }`}
                >
                  <option value="">Select destination column…</option>
                  {availableDests.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}{d.type ? ` (${d.type})` : ""}
                    </option>
                  ))}
                </select>

                {/* Remove */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    className="p-1 text-on-surface-variant hover:text-error transition-colors"
                    aria-label="Remove mapping"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Mapping button */}
      <div className="px-4 py-3 border-t border-outline-variant">
        <button
          type="button"
          onClick={addRow}
          className="flex items-center gap-2 px-3 py-2 border border-dashed border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary transition-colors w-full justify-center font-label text-[length:var(--text-label-sm)] uppercase tracking-widest"
        >
          <Icon name="add" size={16} />
          Add Mapping
        </button>
      </div>
    </WorkspaceModal>
  );
}
