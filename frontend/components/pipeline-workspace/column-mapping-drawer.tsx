"use client";

import { useState, useMemo, useCallback } from "react";
import { Icon } from "@/components/ui/icon";

// ── Types ───────────────────────────────────────────────────────────────────

export interface ColumnItem {
  id: string;
  name: string;
  type: string;
}

export interface ColumnMappingDrawerProps {
  open: boolean;
  sourceColumns: ColumnItem[];
  selectedColumns: ColumnItem[];
  onSave: (selected: ColumnItem[]) => void;
  onCancel: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function ColumnMappingDrawer({
  open,
  sourceColumns,
  selectedColumns,
  onSave,
  onCancel,
}: ColumnMappingDrawerProps) {
  // Local draft state — changes only apply on Save
  const [selected, setSelected] = useState<ColumnItem[]>(selectedColumns);
  const [leftSearch, setLeftSearch] = useState("");
  const [rightSearch, setRightSearch] = useState("");
  const [leftHighlighted, setLeftHighlighted] = useState<Set<string>>(new Set());
  const [rightHighlighted, setRightHighlighted] = useState<Set<string>>(new Set());
  const [useGridVariable, setUseGridVariable] = useState(false);

  // Available columns = source columns not yet in selected
  const selectedIds = useMemo(() => new Set(selected.map((c) => c.id)), [selected]);

  const availableColumns = useMemo(
    () => sourceColumns.filter((c) => !selectedIds.has(c.id)),
    [sourceColumns, selectedIds],
  );

  // Filtered lists based on search
  const filteredAvailable = useMemo(() => {
    if (!leftSearch.trim()) return availableColumns;
    const q = leftSearch.toLowerCase();
    return availableColumns.filter(
      (c) => c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q),
    );
  }, [availableColumns, leftSearch]);

  const filteredSelected = useMemo(() => {
    if (!rightSearch.trim()) return selected;
    const q = rightSearch.toLowerCase();
    return selected.filter(
      (c) => c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q),
    );
  }, [selected, rightSearch]);

  // ── Transfer actions ────────────────────────────────────────────────────

  const moveRight = useCallback(() => {
    const toMove = availableColumns.filter((c) => leftHighlighted.has(c.id));
    if (toMove.length === 0) return;
    setSelected((prev) => [...prev, ...toMove]);
    setLeftHighlighted(new Set());
  }, [availableColumns, leftHighlighted]);

  const moveAllRight = useCallback(() => {
    setSelected((prev) => [...prev, ...availableColumns]);
    setLeftHighlighted(new Set());
  }, [availableColumns]);

  const moveLeft = useCallback(() => {
    const toRemoveIds = new Set(
      selected.filter((c) => rightHighlighted.has(c.id)).map((c) => c.id),
    );
    if (toRemoveIds.size === 0) return;
    setSelected((prev) => prev.filter((c) => !toRemoveIds.has(c.id)));
    setRightHighlighted(new Set());
  }, [selected, rightHighlighted]);

  const moveAllLeft = useCallback(() => {
    setSelected([]);
    setRightHighlighted(new Set());
  }, []);

  // ── Reorder actions ─────────────────────────────────────────────────────

  const moveUp = useCallback(() => {
    if (rightHighlighted.size !== 1) return;
    const id = [...rightHighlighted][0];
    const idx = selected.findIndex((c) => c.id === id);
    if (idx <= 0) return;
    const next = [...selected];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    setSelected(next);
  }, [selected, rightHighlighted]);

  const moveDown = useCallback(() => {
    if (rightHighlighted.size !== 1) return;
    const id = [...rightHighlighted][0];
    const idx = selected.findIndex((c) => c.id === id);
    if (idx < 0 || idx >= selected.length - 1) return;
    const next = [...selected];
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    setSelected(next);
  }, [selected, rightHighlighted]);

  // ── Selection toggle helpers ────────────────────────────────────────────

  const toggleLeftHighlight = useCallback((id: string) => {
    setLeftHighlighted((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleRightHighlight = useCallback((id: string) => {
    setRightHighlighted((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-surface/80 backdrop-blur-sm"
        onClick={onCancel}
      />

      {/* Modal */}
      <div className="relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full max-w-4xl max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Icon name="view_column" size={20} className="text-primary" />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              Load columns
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 hover:bg-surface-container-high transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Use Grid Variable toggle */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-outline-variant">
          <label className="flex items-center gap-2 cursor-pointer text-on-surface-variant font-label text-[length:var(--text-label-sm)]">
            <input
              type="checkbox"
              checked={useGridVariable}
              onChange={(e) => setUseGridVariable(e.target.checked)}
              className="w-4 h-4 accent-primary"
            />
            Use Grid Variable
          </label>
        </div>

        {/* Dual-list body */}
        <div className="flex-1 flex items-stretch gap-0 overflow-hidden p-4">
          {/* Left panel — Available columns */}
          <div className="flex-1 flex flex-col border border-outline-variant rounded-sm overflow-hidden">
            <div className="px-3 py-2 bg-surface-container-low border-b border-outline-variant">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
                Load columns
              </span>
            </div>
            <div className="px-3 py-2 border-b border-outline-variant">
              <div className="flex items-center gap-1 border border-outline-variant rounded-sm px-2 py-1">
                <Icon name="search" size={16} className="text-on-surface-variant" />
                <input
                  type="text"
                  value={leftSearch}
                  onChange={(e) => setLeftSearch(e.target.value)}
                  placeholder="Search columns..."
                  className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filteredAvailable.length === 0 ? (
                <div className="px-3 py-4 text-center text-on-surface-variant text-sm">
                  No columns available
                </div>
              ) : (
                filteredAvailable.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleLeftHighlight(col.id)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-sm transition-colors ${
                      leftHighlighted.has(col.id)
                        ? "bg-primary/10 text-on-surface"
                        : "text-on-surface hover:bg-surface-container-high"
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="text-xs text-on-surface-variant ml-2 shrink-0">
                      {col.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Center — Transfer & Reorder buttons */}
          <div className="flex flex-col items-center justify-center gap-1 px-3">
            <TransferButton
              icon="keyboard_double_arrow_right"
              onClick={moveAllRight}
              title="Move all right"
              disabled={availableColumns.length === 0}
            />
            <TransferButton
              icon="chevron_right"
              onClick={moveRight}
              title="Move selected right"
              disabled={leftHighlighted.size === 0}
            />
            <TransferButton
              icon="chevron_left"
              onClick={moveLeft}
              title="Move selected left"
              disabled={rightHighlighted.size === 0}
            />
            <TransferButton
              icon="keyboard_double_arrow_left"
              onClick={moveAllLeft}
              title="Move all left"
              disabled={selected.length === 0}
            />
            <div className="h-3" />
            <TransferButton
              icon="keyboard_arrow_up"
              onClick={moveUp}
              title="Move up"
              disabled={rightHighlighted.size !== 1}
            />
            <TransferButton
              icon="keyboard_arrow_down"
              onClick={moveDown}
              title="Move down"
              disabled={rightHighlighted.size !== 1}
            />
          </div>

          {/* Right panel — Selected columns */}
          <div className="flex-1 flex flex-col border border-outline-variant rounded-sm overflow-hidden">
            <div className="px-3 py-2 bg-surface-container-low border-b border-outline-variant">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
                Selected Load columns
              </span>
            </div>
            <div className="px-3 py-2 border-b border-outline-variant">
              <div className="flex items-center gap-1 border border-outline-variant rounded-sm px-2 py-1">
                <Icon name="search" size={16} className="text-on-surface-variant" />
                <input
                  type="text"
                  value={rightSearch}
                  onChange={(e) => setRightSearch(e.target.value)}
                  placeholder="Search columns..."
                  className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filteredSelected.length === 0 ? (
                <div className="px-3 py-4 text-center text-on-surface-variant text-sm">
                  No columns selected
                </div>
              ) : (
                filteredSelected.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleRightHighlight(col.id)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-sm transition-colors ${
                      rightHighlighted.has(col.id)
                        ? "bg-primary/10 text-on-surface"
                        : "text-on-surface hover:bg-surface-container-high"
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="text-xs text-on-surface-variant ml-2 shrink-0">
                      {col.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(selected)}
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Transfer Button ─────────────────────────────────────────────────────────

function TransferButton({
  icon,
  onClick,
  title,
  disabled,
}: {
  icon: string;
  onClick: () => void;
  title: string;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      className="w-8 h-8 flex items-center justify-center border border-outline-variant rounded-sm text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
