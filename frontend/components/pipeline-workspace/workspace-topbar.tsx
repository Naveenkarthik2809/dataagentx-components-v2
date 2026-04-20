"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { ViewMode, EnvironmentType, NodeType } from "@/lib/pipeline-workspace/types";

const envOptions: { value: EnvironmentType; label: string; icon: string }[] = [
  { value: "development", label: "Dev", icon: "code" },
  { value: "staging", label: "Staging", icon: "science" },
  { value: "production", label: "Prod", icon: "rocket_launch" },
];

const branches = ["main", "feature/etl-v2", "fix/null-handling", "staging"];

/** Node-type toolbar items — clicking opens the respective modal / adds a node */
const nodeTypeItems: { type: NodeType; icon: string; label: string; defaultLabel: string }[] = [
  { type: "source-table", icon: "database", label: "Source", defaultLabel: "New Source" },
  { type: "transform", icon: "transform", label: "Transform", defaultLabel: "New Transform" },
  { type: "exposure", icon: "cloud_upload", label: "Target", defaultLabel: "New Target" },
  { type: "model", icon: "view_in_ar", label: "Model", defaultLabel: "New Model" },
  { type: "test", icon: "bug_report", label: "Test", defaultLabel: "New Test" },
  { type: "snapshot", icon: "photo_camera", label: "Snapshot", defaultLabel: "New Snapshot" },
];

export function WorkspaceTopBar() {
  const {
    pipelineName, setPipelineName, isDraft,
    viewMode, setViewMode,
    environment, setEnvironment,
    branch, setBranch,
    selectedNodeIds,
    startExecution,
    publishDraft,
    setSourceModalOpen,
    setTransformModalOpen,
    setTargetModalOpen,
    setDestinationModalOpen,
    addNode, nodes,
  } = useWorkspaceStore();

  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(pipelineName);
  const [envOpen, setEnvOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const showComingSoon = (feature: string) => setToast(`${feature} — Coming soon`);

  const handleNameSubmit = () => {
    if (editValue.trim()) setPipelineName(editValue.trim());
    setEditing(false);
  };

  /** When a node-type button is clicked, open the appropriate modal or add a node */
  const handleNodeTypeClick = useCallback((type: NodeType, defaultLabel: string) => {
    if (type === "source-table") {
      setSourceModalOpen(true);
      return;
    }
    if (type === "transform") {
      setTransformModalOpen(true);
      return;
    }
    if (type === "exposure") {
      // "Target" button
      setTargetModalOpen(true);
      return;
    }
    if (type === "model") {
      showComingSoon("Model");
      return;
    }
    // For test, snapshot — coming soon
    if (type === "test" || type === "snapshot") {
      showComingSoon(defaultLabel.replace("New ", ""));
      return;
    }
  }, [setSourceModalOpen, setTransformModalOpen, setTargetModalOpen, setDestinationModalOpen, addNode, nodes]);

  const selectedCount = selectedNodeIds.size;

  return (
    <div className="shrink-0">
      {/* ── Row 1: Main topbar ──────────────────────────────────────────── */}
      <div className="h-12 flex items-center justify-between px-4 border-b border-outline-variant bg-surface-container-lowest">
        {/* Left section */}
        <div className="flex items-center gap-4">
          {/* View toggle */}
          <div className="flex border border-outline-variant">
            {(["canvas", "file-tree"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`flex items-center gap-1 px-2.5 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                  viewMode === mode
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <Icon name={mode === "canvas" ? "account_tree" : "folder_open"} size={14} />
                {mode === "canvas" ? "Graph" : "Files"}
              </button>
            ))}
          </div>

          {/* Pipeline name */}
          <div className="flex items-center gap-2">
            {editing ? (
              <input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleNameSubmit}
                onKeyDown={(e) => { if (e.key === "Enter") handleNameSubmit(); if (e.key === "Escape") setEditing(false); }}
                className="bg-transparent border-b-2 border-primary px-1 py-0.5 font-headline text-[length:var(--text-title-md)] text-on-surface outline-none w-64"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setEditValue(pipelineName); setEditing(true); }}
                className="font-headline text-[length:var(--text-title-md)] text-on-surface hover:text-primary transition-colors"
              >
                {pipelineName}
              </button>
            )}
            {isDraft && (
              <span className="px-1.5 py-0.5 bg-tertiary-container text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
                Draft
              </span>
            )}
          </div>
        </div>

        {/* Right section */}
        <div className="flex items-center gap-3">
          {/* Environment selector — disabled */}
          <div className="relative">
            <button
              type="button"
              className="flex items-center gap-1.5 px-2.5 py-1 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant/50 cursor-not-allowed"
            >
              <Icon name={envOptions.find((e) => e.value === environment)?.icon ?? "code"} size={14} />
              {envOptions.find((e) => e.value === environment)?.label}
              <Icon name="expand_more" size={14} />
            </button>
          </div>

          {/* Branch selector — disabled */}
          <div className="relative">
            <button
              type="button"
              className="flex items-center gap-1.5 px-2.5 py-1 border border-outline-variant font-label text-[length:var(--text-label-sm)] tracking-widest text-on-surface-variant/50 cursor-not-allowed"
            >
              <Icon name="fork_right" size={14} />
              {branch}
              <Icon name="expand_more" size={14} />
            </button>
          </div>

          {/* Dry Run */}
          <button
            type="button"
            onClick={() => startExecution("dry-run")}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
          >
            <Icon name="science" size={14} />
            Dry Run
          </button>

          {/* Run */}
          <button
            type="button"
            onClick={() => startExecution("run")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="play_arrow" size={14} />
            Run{selectedCount > 0 ? ` (${selectedCount})` : ""}
          </button>

          {/* Publish */}
          <button
            type="button"
            onClick={() => showComingSoon("Publish")}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-primary text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
          >
            <Icon name="cloud_upload" size={14} />
            Publish
          </button>
        </div>
      </div>

      {/* ── Row 2: Node-type toolbar ───────────────────────────────────── */}
      <div className="h-10 flex items-center gap-2 px-4 border-b border-outline-variant bg-surface-container-low">
        {nodeTypeItems.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => handleNodeTypeClick(item.type, item.defaultLabel)}
            className="flex items-center gap-1.5 px-3 py-1 border border-outline-variant bg-surface-container-lowest font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
          >
            <Icon name={item.icon} size={14} />
            {item.label}
          </button>
        ))}

        {/* Browse button */}
        <button
          type="button"
          onClick={() => showComingSoon("Browse")}
          className="flex items-center gap-1.5 px-3 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:opacity-90 transition-opacity"
        >
          <Icon name="add" size={14} />
          Browse
        </button>

        {/* Settings gear (right-aligned) */}
        <button
          type="button"
          className="ml-auto p-1 text-on-surface-variant hover:text-on-surface transition-colors"
          aria-label="Workspace settings"
        >
          <Icon name="settings" size={18} />
        </button>
      </div>

      {/* Toast — portal to body so it's above everything */}
      {toast && typeof document !== "undefined" && createPortal(
        <div className="fixed top-5 right-6 z-[99999] flex items-center gap-2 px-5 py-3 bg-primary text-on-primary shadow-brutalist">
          <Icon name="info" size={16} className="shrink-0" />
          <span className="font-label text-sm whitespace-nowrap">{toast}</span>
        </div>,
        document.body,
      )}
    </div>
  );
}
