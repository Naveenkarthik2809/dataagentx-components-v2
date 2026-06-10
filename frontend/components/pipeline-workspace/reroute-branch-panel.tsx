"use client";

import React, { useState, useCallback, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RerouteBranchModal } from "./reroute-branch-modal";
import type {
  RerouteNodeConfig,
  RerouteBranch,
} from "@/lib/pipeline-workspace/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface RerouteBranchPanelProps {
  nodeId: string;
  config: RerouteNodeConfig;
  upstreamColumns: string[];
  onConfigChange: (config: RerouteNodeConfig) => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function generateBranchId(): string {
  return `branch-${crypto.randomUUID().slice(0, 8)}`;
}

function getNextBranchLabel(branches: RerouteBranch[]): string {
  return `Branch ${branches.length + 1}`;
}

// ── Component ────────────────────────────────────────────────────────────────

export function RerouteBranchPanel({
  nodeId,
  config,
  upstreamColumns,
  onConfigChange,
}: RerouteBranchPanelProps) {
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<RerouteBranch | null>(null);
  const [modalBranch, setModalBranch] = useState<RerouteBranch | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const branches = config.branches;

  // ── Branch CRUD ──────────────────────────────────────────────────────────

  const addBranch = useCallback(() => {
    const newBranch: RerouteBranch = {
      id: generateBranchId(),
      label: getNextBranchLabel(branches),
      conditions: [],
      combinator: "and",
    };
    onConfigChange({
      ...config,
      branches: [...branches, newBranch],
    });
  }, [config, branches, onConfigChange]);

  const removeBranch = useCallback(
    (branchId: string) => {
      onConfigChange({
        ...config,
        branches: branches.filter((b) => b.id !== branchId),
      });
    },
    [config, branches, onConfigChange],
  );

  const handleRemoveClick = useCallback(
    (branch: RerouteBranch) => {
      if (branch.conditions.length > 0) {
        setConfirmRemove(branch);
      } else {
        removeBranch(branch.id);
      }
    },
    [removeBranch],
  );

  const confirmRemoveBranch = useCallback(() => {
    if (confirmRemove) {
      removeBranch(confirmRemove.id);
      setConfirmRemove(null);
    }
  }, [confirmRemove, removeBranch]);

  // ── Modal save ───────────────────────────────────────────────────────────

  const handleModalSave = useCallback(
    (updated: RerouteBranch) => {
      onConfigChange({
        ...config,
        branches: branches.map((b) => (b.id === updated.id ? updated : b)),
      });
      setModalBranch(null);
    },
    [config, branches, onConfigChange],
  );

  // ── Inline label editing ─────────────────────────────────────────────────

  const startEditing = useCallback((branch: RerouteBranch) => {
    setEditingBranchId(branch.id);
    setEditingLabel(branch.label);
    setTimeout(() => editInputRef.current?.focus(), 0);
  }, []);

  const commitLabel = useCallback(() => {
    if (editingBranchId && editingLabel.trim()) {
      onConfigChange({
        ...config,
        branches: branches.map((b) =>
          b.id === editingBranchId ? { ...b, label: editingLabel.trim() } : b,
        ),
      });
    }
    setEditingBranchId(null);
    setEditingLabel("");
  }, [editingBranchId, editingLabel, config, branches, onConfigChange]);

  const handleLabelKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        commitLabel();
      } else if (e.key === "Escape") {
        setEditingBranchId(null);
        setEditingLabel("");
      }
    },
    [commitLabel],
  );

  // ── Drag-and-drop reorder ────────────────────────────────────────────────

  const handleDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, idx: number) => {
      setDragIdx(idx);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(idx));
    },
    [],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>, idx: number) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDragOverIdx(idx);
    },
    [],
  );

  const handleDragLeave = useCallback(() => {
    setDragOverIdx(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, toIdx: number) => {
      e.preventDefault();
      setDragOverIdx(null);

      if (dragIdx === null || dragIdx === toIdx) {
        setDragIdx(null);
        return;
      }

      const reordered = [...branches];
      const [moved] = reordered.splice(dragIdx, 1);
      reordered.splice(toIdx, 0, moved);

      onConfigChange({
        ...config,
        branches: reordered,
      });
      setDragIdx(null);
    },
    [dragIdx, branches, config, onConfigChange],
  );

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setDragOverIdx(null);
  }, []);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-1">
      {/* Section label */}
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Branches
        </span>
        <span className="text-[length:var(--text-label-sm)] text-on-surface-variant/60">
          {branches.length} branch{branches.length !== 1 ? "es" : ""}
        </span>
      </div>

      {/* Branch list */}
      <div className="flex flex-col gap-0.5">
        {branches.map((branch, idx) => (
          <div
            key={branch.id}
            draggable
            onDragStart={(e) => handleDragStart(e, idx)}
            onDragOver={(e) => handleDragOver(e, idx)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, idx)}
            onDragEnd={handleDragEnd}
            className={`
              group flex items-center gap-2 px-2 py-2 rounded-md
              border transition-all cursor-pointer
              ${dragIdx === idx ? "opacity-40" : "opacity-100"}
              ${dragOverIdx === idx ? "border-primary bg-primary/5" : "border-transparent hover:bg-surface-container-low"}
            `}
            onClick={() => setModalBranch(branch)}
          >
            {/* Drag handle */}
            <span
              className="text-on-surface-variant/30 group-hover:text-on-surface-variant transition-colors shrink-0 cursor-grab active:cursor-grabbing"
              onClick={(e) => e.stopPropagation()}
            >
              <Icon name="drag_indicator" size={16} />
            </span>

            {/* Branch label (editable) */}
            <div className="flex-1 min-w-0" onClick={(e) => { if (editingBranchId === branch.id) e.stopPropagation(); }}>
              {editingBranchId === branch.id ? (
                <input
                  ref={editInputRef}
                  type="text"
                  value={editingLabel}
                  onChange={(e) => setEditingLabel(e.target.value)}
                  onBlur={commitLabel}
                  onKeyDown={handleLabelKeyDown}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full border border-primary bg-surface-container-lowest px-2 py-0.5 text-sm text-on-surface focus:outline-none rounded"
                  aria-label={`Rename branch ${branch.label}`}
                />
              ) : (
                <span className="block text-sm text-on-surface truncate">
                  {branch.label}
                </span>
              )}
            </div>

            {/* Edit (pencil) button */}
            {editingBranchId !== branch.id && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); startEditing(branch); }}
                className="shrink-0 text-on-surface-variant/30 hover:text-primary transition-colors opacity-0 group-hover:opacity-100"
                aria-label={`Rename branch ${branch.label}`}
                title={`Rename "${branch.label}"`}
              >
                <Icon name="edit" size={14} />
              </button>
            )}

            {/* Condition count badge */}
            <span className="shrink-0 text-[length:var(--text-label-sm)] text-on-surface-variant/60 tabular-nums">
              {branch.conditions.length} cond.
            </span>

            {/* Remove button */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleRemoveClick(branch); }}
              className="shrink-0 text-on-surface-variant/30 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
              aria-label={`Remove branch ${branch.label}`}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>

      {/* Add Branch button */}
      <button
        type="button"
        onClick={addBranch}
        className="flex items-center gap-2 px-2 py-2 mt-1 text-on-surface-variant/60 hover:text-primary hover:bg-surface-container-low transition-colors rounded-md border border-dashed border-outline-variant/40"
      >
        <Icon name="add" size={16} />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
          Add Branch
        </span>
      </button>

      {/* Fixed Else row */}
      <div className="flex items-center gap-2 px-2 py-2 mt-1 rounded-md bg-surface-container-low/50 border border-outline-variant/20">
        <span className="text-on-surface-variant/30 shrink-0">
          <Icon name="lock" size={14} />
        </span>
        <span className="flex-1 text-sm text-on-surface-variant italic">
          Else (default)
        </span>
        <span className="shrink-0 text-[length:var(--text-label-sm)] text-on-surface-variant/40">
          fallback
        </span>
      </div>

      {/* Branch conditions modal */}
      {modalBranch && (
        <RerouteBranchModal
          open={!!modalBranch}
          branch={modalBranch}
          upstreamColumns={upstreamColumns}
          onSave={handleModalSave}
          onCancel={() => setModalBranch(null)}
        />
      )}

      {/* Confirmation dialog for removing branches with conditions */}
      <ConfirmDialog
        open={!!confirmRemove}
        title="Remove Branch"
        description={
          confirmRemove
            ? `Branch "${confirmRemove.label}" has ${confirmRemove.conditions.length} condition${confirmRemove.conditions.length !== 1 ? "s" : ""} defined. Are you sure you want to remove it?`
            : ""
        }
        confirmLabel="Remove"
        cancelLabel="Keep"
        variant="danger"
        onConfirm={confirmRemoveBranch}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  );
}
