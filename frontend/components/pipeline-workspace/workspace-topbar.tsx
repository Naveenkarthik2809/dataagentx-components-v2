"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { useSystemRuntimesStore } from "@/stores/system-runtimes-store";
import { RUNTIME_CONFIGS } from "@/lib/pipeline-workspace/types";

export function WorkspaceTopBar() {
  const router = useRouter();

  // Individual selectors for minimal re-renders
  const pipelineName = useWorkspaceStore((s) => s.pipelineName);
  const setPipelineName = useWorkspaceStore((s) => s.setPipelineName);
  const isDraft = useWorkspaceStore((s) => s.isDraft);
  const branch = useWorkspaceStore((s) => s.branch);
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const setSidebarTab = useWorkspaceStore((s) => s.setSidebarTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const sidebarTab = useWorkspaceStore((s) => s.sidebarTab);
  const setPublishSidebarOpen = useWorkspaceStore((s) => s.setPublishSidebarOpen);

  // Resolve locked runtime from system-runtimes-store using pipeline.systemRuntimeId
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const runtimes = useSystemRuntimesStore((s) => s.runtimes);
  const fetchRuntimes = useSystemRuntimesStore((s) => s.fetchRuntimes);

  // Pipeline execution store — for triggering real executions
  const executePipeline = usePipelineExecutionStore((s) => s.executePipeline);

  // Handler to start execution via pipeline-execution-store
  const handleStartExecution = useCallback(
    async (mode: "run" | "dry-run") => {
      if (!currentPipelineId) return;
      // Open the runner panel in workspace store
      useWorkspaceStore.getState().openRunner(mode);
      // Trigger real execution via the execution store
      await executePipeline(currentPipelineId, { dry_run: mode === "dry-run" });
    },
    [currentPipelineId, executePipeline],
  );

  // Ensure runtimes are loaded
  useEffect(() => {
    fetchRuntimes();
  }, [fetchRuntimes]);

  // Resolve the runtime for the current pipeline
  const resolvedRuntime = useMemo(() => {
    const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);
    const systemRuntimeId = currentPipeline?.systemRuntimeId;
    if (!systemRuntimeId) return null;
    return runtimes.find((r) => r.id === systemRuntimeId) ?? null;
  }, [pipelines, currentPipelineId, runtimes]);

  // Derive display label and icon from resolved runtime or fallback to RUNTIME_CONFIGS
  const runtimeLabel = useMemo(() => {
    if (resolvedRuntime) return resolvedRuntime.name;
    // Fallback to workspace-store runtimeEnvironment for backwards compatibility
    const runtimeEnvironment = useWorkspaceStore.getState().runtimeEnvironment;
    return RUNTIME_CONFIGS[runtimeEnvironment]?.label ?? "Runtime";
  }, [resolvedRuntime]);

  const runtimeIcon = useMemo(() => {
    if (resolvedRuntime) {
      // Map runtimeType to an icon
      const iconMap: Record<string, string> = {
        snowflake: "ac_unit",
        databricks: "database",
        "dataagentx": "memory",
      };
      return iconMap[resolvedRuntime.runtimeType] ?? "memory";
    }
    const runtimeEnvironment = useWorkspaceStore.getState().runtimeEnvironment;
    return RUNTIME_CONFIGS[runtimeEnvironment]?.icon ?? "memory";
  }, [resolvedRuntime]);

  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(pipelineName);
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

  const showComingSoon = useCallback(
    (feature: string) => setToast(`${feature} — Coming soon`),
    [],
  );

  const handleNameSubmit = () => {
    if (editValue.trim()) {
      setPipelineName(editValue.trim());
    }
    setEditing(false);
  };

  const selectedCount = selectedNodeIds.size;

  return (
    <div className="shrink-0">
      {/* ── Row 1: Main topbar ──────────────────────────────────────────── */}
      <div className="h-11 md:h-12 lg:h-14 flex items-center justify-between px-2 md:px-4 lg:px-6 border-b border-outline-variant bg-surface-container-lowest">
        {/* Left section */}
        <div className="flex items-center gap-2 md:gap-3 lg:gap-4 min-w-0">
          {/* Back to Pipelines */}
          <button
            type="button"
            onClick={() => {
              router.push("/pipelines/dashboard");
              usePipelineBuilderStore.getState().closePipeline();
            }}
            className="p-1 md:p-1.5 text-on-surface-variant hover:text-primary transition-colors shrink-0"
            aria-label="Back to Pipelines"
          >
            <Icon name="arrow_back" size={18} />
          </button>

          {/* Pipeline name */}
          <div className="flex items-center gap-2 min-w-0">
            {editing ? (
              <input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleNameSubmit}
                onKeyDown={(e) => { if (e.key === "Enter") handleNameSubmit(); if (e.key === "Escape") setEditing(false); }}
                className="bg-transparent border-b-2 border-primary px-1 py-0.5 font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface outline-none w-40 md:w-64"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setEditValue(pipelineName); setEditing(true); }}
                className="group flex items-center gap-1.5 font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface hover:text-primary transition-colors truncate max-w-[120px] md:max-w-none border-b border-dashed border-transparent hover:border-on-surface-variant"
                title="Click to rename"
              >
                {pipelineName}
                <Icon name="edit" size={14} className="opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
              </button>
            )}
            {isDraft && (
              <span className="px-1.5 py-0.5 bg-secondary-container text-on-secondary-container font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest shrink-0">
                Draft
              </span>
            )}
            {!isDraft && (
              <span className="px-1.5 py-0.5 bg-tertiary-container text-on-tertiary-container font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest shrink-0">
                Active
              </span>
            )}
          </div>
        </div>

        {/* Right section */}
        <div className="flex items-center gap-1.5 md:gap-2 lg:gap-3 shrink-0">
          {/* Schemas button */}
          <button
            type="button"
            onClick={() => setSidebarTab("schemas")}
            className={`flex items-center gap-1 md:gap-1.5 px-1.5 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 border font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              sidebarOpen && sidebarTab === "schemas"
                ? "border-primary bg-primary/10 text-primary"
                : "border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-primary"
            }`}
          >
            <Icon name="storage" size={14} />
            <span className="hidden md:inline">Schemas</span>
          </button>

          {/* Runtime Environment — locked after initial selection */}
          <div className="relative">
            <div
              className="flex items-center gap-1 md:gap-1.5 px-1.5 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 border border-outline-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant/60 cursor-not-allowed"
              title="Runtime is locked — set during pipeline creation"
              aria-label={`Runtime: ${runtimeLabel} (locked)`}
            >
              <Icon name={runtimeIcon} size={14} />
              <span className="hidden md:inline">{runtimeLabel}</span>
              <Icon name="lock" size={12} className="ml-0.5 opacity-50" />
            </div>
          </div>

          {/* Branch selector — disabled */}
          <div className="relative hidden md:block">
            <button
              type="button"
              className="flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 border border-outline-variant font-label text-[length:var(--text-label-sm)] tracking-widest text-on-surface-variant/50 cursor-not-allowed"
            >
              <Icon name="fork_right" size={14} />
              {branch}
              <Icon name="expand_more" size={14} />
            </button>
          </div>

          {/* Dry Run */}
          <button
            type="button"
            onClick={() => handleStartExecution("dry-run")}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 border border-outline-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
          >
            <Icon name="science" size={14} />
            <span className="hidden sm:inline">Dry Run</span>
          </button>

          {/* Run */}
          <button
            type="button"
            onClick={() => handleStartExecution("run")}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 bg-primary text-on-primary font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="play_arrow" size={14} />
            Run{selectedCount > 0 ? ` (${selectedCount})` : ""}
          </button>

          {/* Publish */}
          <button
            type="button"
            onClick={() => setPublishSidebarOpen(true)}
            className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 lg:px-4 lg:py-2 border border-primary text-primary font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
          >
            <Icon name="cloud_upload" size={14} />
            <span className="hidden sm:inline">Publish</span>
          </button>
        </div>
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
