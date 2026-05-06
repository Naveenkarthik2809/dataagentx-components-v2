"use client";

import { useState, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";

/** Fallback destination columns if none provided dynamically */
const fallbackDestinationColumns = [
  { name: "customer_id", type: "INTEGER" },
  { name: "name", type: "VARCHAR(128)" },
  { name: "email_hash", type: "VARCHAR(64)" },
  { name: "country", type: "VARCHAR(3)" },
  { name: "status", type: "VARCHAR(20)" },
  { name: "registered_at", type: "TIMESTAMP" },
  { name: "total_orders", type: "INTEGER" },
  { name: "total_spent", type: "DECIMAL(10,2)" },
];

export function ColumnMapper() {
  const {
    columnMapperOpen, setColumnMapperOpen,
    columnMappings, setColumnMappings,
    columnMapperDestinations,
    loadType, setLoadType,
  } = useWorkspaceStore();

  // Use dynamic destinations if provided, otherwise fallback
  const destinationColumns = columnMapperDestinations.length > 0
    ? columnMapperDestinations
    : fallbackDestinationColumns;

  // Local draft state so changes only apply on "Apply"
  const [draft, setDraft] = useState(columnMappings);

  // Reset draft when modal opens
  useEffect(() => {
    if (columnMapperOpen) {
      setDraft(columnMappings);
    }
  }, [columnMapperOpen, columnMappings]);

  if (!columnMapperOpen) return null;

  const mappedCount = draft.filter((m) => m.mapped).length;
  const unmappedCount = draft.length - mappedCount;

  // Track which destination columns are already used
  const usedDestinations = new Set(
    draft.filter((m) => m.mapped).map((m) => m.destinationColumn),
  );

  const handleSelectDestination = (sourceColumn: string, destName: string) => {
    const destCol = destinationColumns.find((d) => d.name === destName);
    setDraft((prev) =>
      prev.map((m) =>
        m.sourceColumn === sourceColumn
          ? {
              ...m,
              destinationColumn: destName,
              destinationType: destCol?.type ?? "",
              mapped: destName !== "",
            }
          : m,
      ),
    );
  };

  const handleUnmap = (sourceColumn: string) => {
    setDraft((prev) =>
      prev.map((m) =>
        m.sourceColumn === sourceColumn
          ? { ...m, destinationColumn: "", destinationType: "", mapped: false }
          : m,
      ),
    );
  };

  const handleApply = () => {
    setColumnMappings(draft);
    setColumnMapperOpen(false);
  };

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
      {/* Stats bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-surface-container-low border-b border-outline-variant">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-tertiary">
            <Icon name="check_circle" size={14} />
            {mappedCount} Mapped
          </span>
          <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            <Icon name="help" size={14} />
            {unmappedCount} Unmapped
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Load Type:</span>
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

      {/* Mapping table */}
      <div className="flex-1 overflow-y-auto">
        {/* Header row */}
        <div className="grid grid-cols-[1fr_32px_1fr_40px] gap-2 px-4 py-2 bg-surface-container-high border-b border-outline-variant sticky top-0 z-10">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Source Column</span>
          <span />
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Destination Column</span>
          <span />
        </div>

        {/* Mapping rows */}
        {draft.map((mapping) => {
          const availableDestinations = destinationColumns.filter(
            (d) => !usedDestinations.has(d.name) || d.name === mapping.destinationColumn,
          );

          return (
            <div
              key={mapping.sourceColumn}
              className={`grid grid-cols-[1fr_32px_1fr_40px] gap-2 px-4 py-2.5 border-b border-outline-variant/50 items-center transition-colors ${
                mapping.mapped ? "bg-surface-container-lowest" : "bg-surface-container-low/50"
              }`}
            >
              {/* Source column (read-only) */}
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm text-on-surface truncate">{mapping.sourceColumn}</span>
                <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0">{mapping.sourceType}</span>
              </div>

              {/* Arrow */}
              <div className="flex justify-center">
                <Icon
                  name={mapping.mapped ? "arrow_forward" : "remove"}
                  size={16}
                  className={mapping.mapped ? "text-primary" : "text-on-surface-variant"}
                />
              </div>

              {/* Destination column (dropdown) */}
              <div>
                <select
                  value={mapping.destinationColumn}
                  onChange={(e) => handleSelectDestination(mapping.sourceColumn, e.target.value)}
                  className={`w-full border px-2 py-1.5 text-sm focus:border-primary focus:outline-none transition-colors ${
                    mapping.mapped
                      ? "bg-surface-container-lowest border-outline-variant text-on-surface"
                      : "bg-surface-container-low border-outline-variant/50 text-on-surface-variant"
                  }`}
                >
                  <option value="">Select column…</option>
                  {availableDestinations.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Unmap button */}
              <div className="flex justify-center">
                {mapping.mapped && (
                  <button
                    type="button"
                    onClick={() => handleUnmap(mapping.sourceColumn)}
                    className="p-1 text-on-surface-variant hover:text-error transition-colors"
                    aria-label={`Unmap ${mapping.sourceColumn}`}
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </WorkspaceModal>
  );
}
