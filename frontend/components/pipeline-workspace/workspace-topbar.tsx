"use client";

import { useState, useRef, useEffect, useCallback } from "react";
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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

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
      setDestinationModalOpen(true);
      return;
    }
    // For test, snapshot — add directly to canvas at a smart position
    const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) + 90 : 120;
    const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 80;
    addNode(type, { x: Math.min(maxX, 400), y: maxY }, defaultLabel);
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
          {/* Environment selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setEnvOpen(!envOpen); setBranchOpen(false); }}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <Icon name={envOptions.find((e) => e.value === environment)?.icon ?? "code"} size={14} />
              {envOptions.find((e) => e.value === environment)?.label}
              <Icon name="expand_more" size={14} />
            </button>
            {envOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setEnvOpen(false)} />
                <div className="absolute right-0 top-full mt-1 z-50 bg-surface-container-lowest border border-outline-variant shadow-brutalist py-1 min-w-[120px]">
                  {envOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => { setEnvironment(opt.value); setEnvOpen(false); }}
                      className={`flex items-center gap-2 w-full px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                        environment === opt.value ? "text-primary bg-surface-container-high" : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                      }`}
                    >
                      <Icon name={opt.icon} size={14} />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Branch selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setBranchOpen(!branchOpen); setEnvOpen(false); }}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-outline-variant font-label text-[length:var(--text-label-sm)] tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <Icon name="fork_right" size={14} />
              {branch}
              <Icon name="expand_more" size={14} />
            </button>
            {branchOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setBranchOpen(false)} />
                <div className="absolute right-0 top-full mt-1 z-50 bg-surface-container-lowest border border-outline-variant shadow-brutalist py-1 min-w-[160px]">
                  {branches.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => { setBranch(b); setBranchOpen(false); }}
                      className={`flex items-center gap-2 w-full px-3 py-1.5 font-label text-[length:var(--text-label-sm)] tracking-widest transition-colors ${
                        branch === b ? "text-primary bg-surface-container-high" : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                      }`}
                    >
                      <Icon name="fork_right" size={14} />
                      {b}
                    </button>
                  ))}
                </div>
              </>
            )}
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
            onClick={publishDraft}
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
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("node-type", item.type);
              e.dataTransfer.setData("node-label", item.defaultLabel);
              e.dataTransfer.effectAllowed = "copy";
            }}
            className="flex items-center gap-1.5 px-3 py-1 border border-outline-variant bg-surface-container-lowest font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-grab active:cursor-grabbing"
          >
            <Icon name={item.icon} size={14} />
            {item.label}
          </button>
        ))}

        {/* Browse button */}
        <button
          type="button"
          onClick={() => setSourceModalOpen(true)}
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
    </div>
  );
}
