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

  // Project-level selectors
  const projectName = useWorkspaceStore((s) => s.projectName);
  const setProjectName = useWorkspaceStore((s) => s.setProjectName);

  // Pipeline-level selectors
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
      // Save pipeline project and components before execution
      await usePipelineBuilderStore.getState().saveAllProgress();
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
    const runtimeEnvironment = useWorkspaceStore.getState().runtimeEnvironment;
    return RUNTIME_CONFIGS[runtimeEnvironment]?.label ?? "Runtime";
  }, [resolvedRuntime]);

  const runtimeIcon = useMemo(() => {
    if (resolvedRuntime) {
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

  // ── Project name editing state ──────────────────────────────────────────
  const [editingProject, setEditingProject] = useState(false);
  const [projectEditValue, setProjectEditValue] = useState(projectName);
  const projectInputRef = useRef<HTMLInputElement>(null);

  // ── Pipeline name editing state ─────────────────────────────────────────
  const [editingPipeline, setEditingPipeline] = useState(false);
  const [pipelineEditValue, setPipelineEditValue] = useState(pipelineName);
  const pipelineInputRef = useRef<HTMLInputElement>(null);

  const [toast, setToast] = useState<string | null>(null);

  // Focus inputs when editing starts
  useEffect(() => {
    if (editingProject && projectInputRef.current) projectInputRef.current.focus();
  }, [editingProject]);

  useEffect(() => {
    if (editingPipeline && pipelineInputRef.current) pipelineInputRef.current.focus();
  }, [editingPipeline]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Project name handlers ───────────────────────────────────────────────
  const handleProjectNameSubmit = () => {
    const trimmed = projectEditValue.trim();
    if (trimmed && trimmed !== projectName) {
      setProjectName(trimmed);
    }
    setEditingProject(false);
  };

  // ── Pipeline name handlers ──────────────────────────────────────────────
  const handlePipelineNameSubmit = () => {
    const trimmed = pipelineEditValue.trim();
    if (trimmed && trimmed !== pipelineName) {
      setPipelineName(trimmed);
    }
    setEditingPipeline(false);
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
              usePipelineBuilderStore.getState().saveAllProgress();
              router.push("/pipelines/dashboard");
              usePipelineBuilderStore.getState().closePipeline();
            }}
            className="p-1 md:p-1.5 text-on-surface-variant hover:text-primary transition-colors shrink-0"
            aria-label="Back to Pipelines"
          >
            <Icon name="arrow_back" size={18} />
          </button>

          {/* Project name (editable) */}
          {projectName && (
            <div className="flex items-center gap-1 min-w-0">
              {editingProject ? (
                <input
                  ref={projectInputRef}
                  value={projectEditValue}
                  onChange={(e) => setProjectEditValue(e.target.value)}
                  onBlur={handleProjectNameSubmit}
                  onKeyDown={(e) => { if (e.key === "Enter") handleProjectNameSubmit(); if (e.key === "Escape") setEditingProject(false); }}
                  className="bg-transparent border-b-2 border-primary px-1 py-0.5 font-headline text-xs md:text-sm text-on-surface-variant outline-none w-32 md:w-48"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => { setProjectEditValue(projectName); setEditingProject(true); }}
                  className="group flex items-center gap-1 font-headline text-xs md:text-sm text-on-surface-variant hover:text-primary transition-colors truncate max-w-[100px] md:max-w-[180px] border-b border-dashed border-transparent hover:border-on-surface-variant"
                  title="Click to rename project"
                >
                  {projectName}
                  <Icon name="edit" size={12} className="opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
                </button>
              )}
              <span className="text-on-surface-variant/40 mx-1 shrink-0">/</span>
            </div>
          )}

          {/* Pipeline name (editable) */}
          <div className="flex items-center gap-2 min-w-0">
            {editingPipeline ? (
              <input
                ref={pipelineInputRef}
                value={pipelineEditValue}
                onChange={(e) => setPipelineEditValue(e.target.value)}
                onBlur={handlePipelineNameSubmit}
                onKeyDown={(e) => { if (e.key === "Enter") handlePipelineNameSubmit(); if (e.key === "Escape") setEditingPipeline(false); }}
                className="bg-transparent border-b-2 border-primary px-1 py-0.5 font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface outline-none w-40 md:w-64"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setPipelineEditValue(pipelineName); setEditingPipeline(true); }}
                className="group flex items-center gap-1.5 font-headline text-sm md:text-[length:var(--text-title-md)] text-on-surface hover:text-primary transition-colors truncate max-w-[120px] md:max-w-none border-b border-dashed border-transparent hover:border-on-surface-variant"
                title="Click to rename pipeline"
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

          {/* Variables button */}
          <button
            type="button"
            onClick={() => setSidebarTab("variables")}
            className={`flex items-center gap-1 md:gap-1.5 px-1.5 py-0.5 md:px-2.5 md:py-1 lg:px-3 lg:py-1.5 border font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              sidebarOpen && sidebarTab === "variables"
                ? "border-primary bg-primary/10 text-primary"
                : "border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-primary"
            }`}
          >
            <Icon name="data_object" size={14} />
            <span className="hidden md:inline">Variables</span>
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
