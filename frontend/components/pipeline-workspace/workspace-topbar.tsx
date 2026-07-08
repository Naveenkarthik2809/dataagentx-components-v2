"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import { useSystemRuntimesStore } from "@/stores/system-runtimes-store";
import { RUNTIME_CONFIGS } from "@/lib/pipeline-workspace/types";
import { PipelineTabDropdown, ViewSwitcher } from "./pipeline-tab-bar";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";
import { usePipelineGitStore } from "@/stores/pipeline-git-store";
import { toast as sonnerToast } from "sonner";

// ── Run Split Button ─────────────────────────────────────────────────────────

function RunSplitButton({
  onRun,
  onDryRun,
  disabled,
  loading,
  selectedCount,
}: {
  onRun: () => void;
  onDryRun: () => void;
  disabled: boolean;
  loading: boolean;
  selectedCount: number;
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [dropdownOpen]);

  return (
    <div className="relative inline-flex" ref={dropdownRef}>
      {/* Primary action: Run */}
      <button
        type="button"
        onClick={onRun}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 pl-3 pr-2.5 py-1.5 bg-primary text-on-primary font-medium text-xs rounded-l-lg transition-all hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {loading ? (
          <svg className="animate-spin shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
        ) : (
          <Icon name="play_arrow" size={14} />
        )}
        <span>Run{selectedCount > 0 ? ` (${selectedCount})` : ""}</span>
      </button>

      {/* Divider + Dropdown chevron */}
      <button
        type="button"
        onClick={() => setDropdownOpen(!dropdownOpen)}
        disabled={disabled}
        className="inline-flex items-center justify-center w-7 py-1.5 bg-primary text-on-primary rounded-r-lg border-l border-white/20 transition-all hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
        aria-label="Run options"
      >
        <Icon name={dropdownOpen ? "expand_less" : "expand_more"} size={16} />
      </button>

      {/* Dropdown */}
      {dropdownOpen && (
        <div className="absolute top-[calc(100%+4px)] right-0 z-50 w-[160px] py-1 bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-xl animate-in fade-in slide-in-from-top-1 duration-150">
          <button
            type="button"
            onClick={() => { setDropdownOpen(false); onRun(); }}
            className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs text-on-surface hover:bg-primary/8 transition-colors"
          >
            <Icon name="play_arrow" size={15} className="text-primary" />
            <span className="font-medium">Full Run</span>
          </button>
          <button
            type="button"
            onClick={() => { setDropdownOpen(false); onDryRun(); }}
            className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs text-on-surface hover:bg-primary/8 transition-colors"
          >
            <Icon name="science" size={15} className="text-primary" />
            <span className="font-medium">Dry Run</span>
          </button>
        </div>
      )}
    </div>
  );
}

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

  // Resolve locked runtime from system-runtimes-store using pipeline.systemRuntimeId
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const runtimes = useSystemRuntimesStore((s) => s.runtimes);
  const fetchRuntimes = useSystemRuntimesStore((s) => s.fetchRuntimes);

  // Pipeline execution store — for triggering real executions
  const executePipeline = usePipelineExecutionStore((s) => s.executePipeline);
  const currentExecution = usePipelineExecutionStore((s) => s.currentExecution);
  const cancelRun = usePipelineExecutionStore((s) => s.cancelRun);
  const resumeRun = usePipelineExecutionStore((s) => s.resumeRun);
  const retryRun = usePipelineExecutionStore((s) => s.retryRun);
  const attachToRun = usePipelineExecutionStore((s) => s.attachToRun);

  // Pipeline project execution status (persistent — survives page reloads/pipeline switches)
  const projectId = useWorkspaceStore((s) => s.projectId);
  const projectExecutionStatus = usePipelineProjectsStore((s) => {
    if (!projectId) return null;
    const project = s.data.find((p) => p.id === projectId);
    return project?.execution_status ?? null;
  });

  // Derived: is a pipeline currently running?
  // In-memory currentExecution takes priority over persistent DB status.
  const currentPhase = currentExecution?.phase;
  const isRunning =
    currentPhase === "running" ||
    (!currentPhase && projectExecutionStatus?.status === "running" &&
      projectExecutionStatus?.pipeline_id === currentPipelineId);

  // Derived: is a pipeline currently paused?
  const isPaused =
    currentPhase === "paused" ||
    (!currentPhase && projectExecutionStatus?.status === "paused" &&
      projectExecutionStatus?.pipeline_id === currentPipelineId);

  // Derived: did the pipeline fail or get cancelled? (retryable states)
  const isFailed =
    currentPhase === "failed" ||
    (!currentPhase && projectExecutionStatus?.status === "failed" &&
      projectExecutionStatus?.pipeline_id === currentPipelineId) ||
    (!currentPhase && projectExecutionStatus?.status === "cancelled" &&
      projectExecutionStatus?.pipeline_id === currentPipelineId);

  // Local loading state: true while saving + waiting for runner to open
  const [isStartingRun, setIsStartingRun] = useState(false);

  // Handler to start execution via pipeline-execution-store
  const handleStartExecution = useCallback(
    async (mode: "run" | "dry-run") => {
      if (!currentPipelineId) return;

      // If a pipeline is already running or paused, just open the runner panel to show existing logs
      const { currentExecution } = usePipelineExecutionStore.getState();
      if (currentExecution?.phase === "running" || currentExecution?.phase === "paused") {
        useWorkspaceStore.getState().openRunner(mode);
        return;
      }

      setIsStartingRun(true);
      try {
        // Reset stale execution state from a previous run
        usePipelineExecutionStore.getState().reset();

        // Close the node config sidebar so the runner panel has full focus
        useWorkspaceStore.setState({
          configSidebarOpen: false,
          selectedNodeIds: new Set(),
          nodes: useWorkspaceStore.getState().nodes.map((n) => ({ ...n, selected: false })),
        });

        // Save pipeline project and components before execution
        await usePipelineBuilderStore.getState().saveAllProgress();
        // Open the runner panel in workspace store
        useWorkspaceStore.getState().openRunner(mode);
        // Trigger real execution via the execution store
        await executePipeline(currentPipelineId, { dry_run: mode === "dry-run" });
      } finally {
        setIsStartingRun(false);
      }
    },
    [currentPipelineId, executePipeline],
  );

  // Handler to view running pipeline — opens runner panel and attaches SSE if not already streaming
  const handleViewRunning = useCallback(() => {
    if (!currentPipelineId) return;

    const { runnerOpen } = useWorkspaceStore.getState();

    // Determine run info from in-memory execution store or persistent project status
    const execState = usePipelineExecutionStore.getState();
    let runId = execState.currentExecution?.id;
    let mode: "run" | "dry-run" = execState.currentExecution?.mode === "dry-run" ? "dry-run" : "run";

    // Fallback to persistent project execution_status if in-memory state is empty
    if (!runId && (projectExecutionStatus?.status === "running" || projectExecutionStatus?.status === "paused")) {
      runId = projectExecutionStatus.run_id;
      mode = projectExecutionStatus.mode === "dry_run" ? "dry-run" : "run";
    }

    if (!runId) return;

    if (!runnerOpen) {
      // Open the runner panel and attach SSE to receive real-time logs
      useWorkspaceStore.getState().openRunner(mode);
      attachToRun(currentPipelineId, runId, mode);
    } else {
      // Already open — just ensure it's visible (uncollapse)
      useWorkspaceStore.setState({ runnerCollapsed: false });
    }
  }, [currentPipelineId, projectExecutionStatus, attachToRun]);

  // Handler to stop a running pipeline
  const handleStopExecution = useCallback(async () => {
    if (!currentPipelineId) return;

    // Get run ID from in-memory state or persistent project status
    const execState = usePipelineExecutionStore.getState();
    const runId = execState.currentExecution?.id ?? projectExecutionStatus?.run_id;
    if (!runId) return;

    await cancelRun(currentPipelineId, runId);

    // Refresh project data so execution_status reflects the cancellation
    if (projectId) {
      usePipelineProjectsStore.getState().fetchProjects();
    }
  }, [currentPipelineId, projectExecutionStatus, cancelRun, projectId]);

  // Handler to resume a paused pipeline
  const handleResumeExecution = useCallback(async () => {
    if (!currentPipelineId) return;
    const execState = usePipelineExecutionStore.getState();
    const runId = execState.currentExecution?.id ?? projectExecutionStatus?.run_id;
    if (!runId) return;
    await resumeRun(currentPipelineId, runId);
  }, [currentPipelineId, projectExecutionStatus, resumeRun]);

  // Handler to retry from the failed step (signals existing workflow)
  const handleRetryFromFailed = useCallback(async () => {
    if (!currentPipelineId) return;
    const execState = usePipelineExecutionStore.getState();
    const runId = execState.currentExecution?.id ?? projectExecutionStatus?.run_id;
    if (!runId) return;
    await retryRun(currentPipelineId, runId, { fromFailed: true });
  }, [currentPipelineId, projectExecutionStatus, retryRun]);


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
    <div className="relative flex items-center justify-between gap-3 pointer-events-none">
      {/* Left floating element: back + project/pipeline name + tab dropdown */}
      <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 h-10 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-xl shadow-sm">
        {/* Back */}
        <button
          type="button"
          onClick={() => {
            // Close all sidebars and modals before navigating away
            useWorkspaceStore.setState({
              configSidebarOpen: false,
              sidebarOpen: false,
              sidebarTab: null,
              inspectorOpen: false,
              inspectorNodeId: null,
              runnerOpen: false,
              runnerMode: null,
              publishSidebarOpen: false,
              addNodeSidebarOpen: false,
              nodeRunDrawerOpen: false,
              variablesPanelOpen: false,
              filterBuilderOpen: false,
              columnMapperOpen: false,
              sourceModalOpen: false,
              targetModalOpen: false,
              transformModalOpen: false,
              destinationModalOpen: false,
              selectedNodeIds: new Set(),
              nodes: useWorkspaceStore.getState().nodes.map((n) => ({ ...n, selected: false })),
            });
            usePipelineValidationStore.setState({
              validationSidebarOpen: false,
              validationModalOpen: false,
              dryRunSidebarOpen: false,
              dryRunModalOpen: false,
              nodePopoverOpen: false,
            });
            usePipelineExecutionStore.getState().reset();
            usePipelineBuilderStore.getState().saveAllProgress();
            router.push("/pipelines/dashboard");
            usePipelineBuilderStore.getState().closePipeline();
          }}
          className="flex items-center gap-1.5 px-2 py-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-md transition-colors shrink-0"
          aria-label="Back to Pipelines"
        >
          <Icon name="menu_open" size={16} />
          <span className="text-xs font-medium">Back</span>
        </button>

        {/* Project name */}
        {projectName && (
          <div className="flex items-center gap-1 min-w-0">
            {editingProject ? (
              <input
                ref={projectInputRef}
                value={projectEditValue}
                onChange={(e) => setProjectEditValue(e.target.value)}
                onBlur={handleProjectNameSubmit}
                onKeyDown={(e) => { if (e.key === "Enter") handleProjectNameSubmit(); if (e.key === "Escape") setEditingProject(false); }}
                className="bg-transparent border-b border-primary px-1 py-0.5 font-headline text-xs text-on-surface-variant outline-none w-28"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setProjectEditValue(projectName); setEditingProject(true); }}
                className="font-headline text-xs text-on-surface-variant hover:text-on-surface transition-colors truncate max-w-[120px]"
                title="Click to rename project"
              >
                {projectName}
              </button>
            )}
            <span className="text-on-surface-variant/30 mx-0.5 shrink-0">/</span>
          </div>
        )}

        {/* Pipeline name */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {editingPipeline ? (
            <input
              ref={pipelineInputRef}
              value={pipelineEditValue}
              onChange={(e) => setPipelineEditValue(e.target.value)}
              onBlur={handlePipelineNameSubmit}
              onKeyDown={(e) => { if (e.key === "Enter") handlePipelineNameSubmit(); if (e.key === "Escape") setEditingPipeline(false); }}
              className="bg-transparent border-b border-primary px-1 py-0.5 font-headline text-sm font-semibold text-on-surface outline-none w-40"
            />
          ) : (
            <button
              type="button"
              onClick={() => { setPipelineEditValue(pipelineName); setEditingPipeline(true); }}
              className="group flex items-center gap-1 font-headline text-sm font-semibold text-on-surface hover:text-primary transition-colors truncate max-w-[180px]"
              title="Click to rename pipeline"
            >
              {pipelineName}
              <Icon name="edit" size={11} className="opacity-0 group-hover:opacity-50 transition-opacity shrink-0" />
            </button>
          )}
          {isDraft && (
            <span className="text-[10px] font-semibold rounded-full px-2 py-0.5 bg-accent-muted text-accent shrink-0">
              Draft
            </span>
          )}
          {!isDraft && (
            <span className="text-[10px] font-semibold rounded-full px-2 py-0.5 bg-tertiary-container text-on-tertiary-container shrink-0">
              Active
            </span>
          )}
        </div>

        {/* Pipeline tab dropdown — after name + status badge */}
        <div className="w-px h-5 bg-outline/30 mx-1" />
        <PipelineTabDropdown />
      </div>

      {/* Center floating element: view switcher */}
      <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-0">
        <ViewSwitcher />
      </div>

      {/* Right floating element: actions */}
      <div className="pointer-events-auto flex items-center gap-1 px-2 py-2 h-10 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-xl shadow-sm">
        {/* Git Branch Dropdown with operations menu */}
        <GitBranchMenu />

        {/* Schemas */}
        <button
          type="button"
          onClick={() => setSidebarTab("schemas")}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium text-xs transition-colors ${
            sidebarOpen && sidebarTab === "schemas"
              ? "bg-primary/10 text-primary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
        >
          <Icon name="storage" size={13} />
          <span className="hidden md:inline">Schemas</span>
        </button>

        {/* Runtime */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant/50 cursor-not-allowed"
          title="Runtime is locked"
        >
          <Icon name={runtimeIcon} size={13} />
          <span className="hidden md:inline">{runtimeLabel}</span>
          <Icon name="lock" size={10} className="opacity-40" />
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-outline/30 mx-0.5" />

        {/* Run / Running / Paused indicator */}
        {isRunning ? (
          <div className="flex items-center gap-1">
            {/* Running indicator — click to view logs */}
            <button
              type="button"
              onClick={handleViewRunning}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-primary/10 text-primary font-medium text-xs rounded-lg border border-primary/30 transition-colors hover:bg-primary/20"
              title="Click to view pipeline logs"
            >
              <svg className="animate-spin shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              <span>Running</span>
            </button>

            {/* Stop button — small icon-only */}
            <button
              type="button"
              onClick={handleStopExecution}
              className="flex items-center justify-center w-7 h-7 rounded-lg bg-error/10 text-error border border-error/20 transition-colors hover:bg-error/20"
              title="Stop pipeline"
              aria-label="Stop pipeline execution"
            >
              <Icon name="stop" size={14} />
            </button>
          </div>
        ) : isPaused ? (
          <div className="flex items-center gap-1">
            {/* Paused indicator — click to open runner panel only */}
            <button
              type="button"
              onClick={() => {
                if (!currentPipelineId) return;
                const { runnerOpen } = useWorkspaceStore.getState();
                if (!runnerOpen) {
                  useWorkspaceStore.getState().openRunner("run");
                  const execState = usePipelineExecutionStore.getState();
                  const runId = execState.currentExecution?.id ?? projectExecutionStatus?.run_id;
                  if (runId) {
                    attachToRun(currentPipelineId, runId, "run");
                  }
                } else {
                  useWorkspaceStore.setState({ runnerCollapsed: false });
                }
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-500/10 text-amber-600 font-medium text-xs rounded-lg border border-amber-500/30 transition-colors hover:bg-amber-500/20"
              title="Click to view pipeline runner"
            >
              <Icon name="pause" size={12} className="shrink-0" />
              <span>Paused</span>
            </button>

            {/* Resume button — resumes and opens runner */}
            <button
              type="button"
              onClick={async () => {
                await handleResumeExecution();
                if (!useWorkspaceStore.getState().runnerOpen) {
                  useWorkspaceStore.getState().openRunner("run");
                }
              }}
              className="flex items-center justify-center w-7 h-7 rounded-lg bg-tertiary/10 text-tertiary border border-tertiary/20 transition-colors hover:bg-tertiary/20"
              title="Resume pipeline"
              aria-label="Resume pipeline execution"
            >
              <Icon name="play_arrow" size={14} />
            </button>

            {/* Stop button */}
            <button
              type="button"
              onClick={handleStopExecution}
              className="flex items-center justify-center w-7 h-7 rounded-lg bg-error/10 text-error border border-error/20 transition-colors hover:bg-error/20"
              title="Stop pipeline"
              aria-label="Stop pipeline execution"
            >
              <Icon name="stop" size={14} />
            </button>
          </div>
        ) : isFailed ? (
          <div className="flex items-center gap-1">
            {/* Normal Run button — always available */}
            <button
              type="button"
              onClick={() => handleStartExecution("run")}
              disabled={isStartingRun}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-primary text-on-primary font-medium text-xs rounded-lg transition-colors hover:opacity-90 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isStartingRun ? (
                <svg className="animate-spin" width="13" height="13" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
              ) : (
                <Icon name="play_arrow" size={13} />
              )}
              Run
            </button>

            {/* Retry from Failed button — next to Run */}
            <button
              type="button"
              onClick={handleRetryFromFailed}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-error/10 text-error font-medium text-xs rounded-lg border border-error/30 transition-colors hover:bg-error/20"
              title="Retry from the failed step (skip completed steps)"
            >
              <Icon name="replay" size={13} className="shrink-0" />
              <span>Retry from Failed</span>
            </button>
          </div>
        ) : (
          <RunSplitButton
            onRun={() => handleStartExecution("run")}
            onDryRun={() => {
              const { openDryRunSidebar } = usePipelineValidationStore.getState();
              openDryRunSidebar();
            }}
            disabled={isStartingRun}
            loading={isStartingRun}
            selectedCount={selectedCount}
          />
        )}

        {/* Validate — opens config sidebar */}
        <button
          type="button"
          onClick={() => {
            const { openValidationSidebar } = usePipelineValidationStore.getState();
            openValidationSidebar();
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium text-xs text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
        >
          <Icon name="verified" size={13} />
          <span className="hidden sm:inline">Validate</span>
        </button>
      </div>

      {/* Toast */}
      {toast && typeof document !== "undefined" && createPortal(
        <div className="fixed top-5 right-6 z-[99999] flex items-center gap-2 px-4 py-2.5 bg-surface-container-lowest border border-outline/40 text-on-surface rounded-lg shadow-lg">
          <Icon name="check_circle" size={14} className="text-tertiary shrink-0" />
          <span className="text-xs font-medium">{toast}</span>
        </div>,
        document.body,
      )}
    </div>
  );
}


// ── Git Branch Menu ──────────────────────────────────────────────────────────

/**
 * Interactive branch dropdown in the top bar with git operations menu.
 * Shows current branch name; clicking opens a dropdown with:
 * - Git operations: Commit, Push, Pull, Compare
 * - Branch creation
 * - Branch list for switching
 *
 * When switching branches with uncommitted changes, shows a confirmation
 * dialog with options: Discard, Save as Draft, or Commit First.
 */
function GitBranchMenu() {
  const config = usePipelineGitStore((s) => s.config);
  const branches = usePipelineGitStore((s) => s.branches);
  const syncStatus = usePipelineGitStore((s) => s.syncStatus);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const fetchBranches = usePipelineGitStore((s) => s.fetchBranches);
  const switchBranch = usePipelineGitStore((s) => s.switchBranch);
  const saveBranchDraft = usePipelineGitStore((s) => s.saveBranchDraft);
  const pull = usePipelineGitStore((s) => s.pull);
  const openSidebar = usePipelineGitStore((s) => s.openSidebar);
  const branch = useWorkspaceStore((s) => s.branch);

  const [isOpen, setIsOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ targetBranch: string } | null>(null);
  const [branchSearch, setBranchSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const currentBranch = config?.currentBranch || branch || "main";
  const pipelineId = config?.pipelineId || "";

  // Compute the behind count for the current branch
  // If the remote branch HEAD differs from our last known commit, there are unpulled changes
  const lastCommitSha = usePipelineGitStore((s) => s.lastCommitSha);
  const currentBranchInfo = branches.find((b) => b.name === currentBranch);
  // Only show unpulled indicator when we have a known local commit SHA to compare against
  const hasUnpulledChanges = !!(
    currentBranchInfo?.lastCommitSha &&
    lastCommitSha &&
    currentBranchInfo.lastCommitSha !== lastCommitSha
  );
  const behindCount = currentBranchInfo?.behind ?? 0;
  // Show behind count (relative to main) if available, or unpulled indicator if SHA differs
  const pullBadge = hasUnpulledChanges ? (behindCount > 0 ? behindCount : 1) : 0;

  // Fetch branches on mount and when pipeline/branch changes to keep ahead/behind counts fresh
  useEffect(() => {
    if (pipelineId) {
      fetchBranches(pipelineId);
    }
  }, [pipelineId, currentBranch, fetchBranches]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  const handleOpen = async () => {
    const opening = !isOpen;
    setIsOpen(opening);
    if (opening && pipelineId) {
      setBranchSearch("");
      await fetchBranches(pipelineId);
    }
  };

  /** Check if there are uncommitted changes (dirty state) */
  const checkDirtyState = async (): Promise<boolean> => {
    try {
      const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
      const componentsStore = usePipelineComponentsStore.getState();
      return componentsStore.dirtyPipelines.has(pipelineId);
    } catch {
      return false;
    }
  };

  /** Get current canvas state (nodes + connections/edges) */
  const getCurrentCanvasState = (): { nodes: any[]; edges: any[] } => {
    const ws = useWorkspaceStore.getState();
    return {
      nodes: ws.nodes ?? [],
      edges: ws.connections ?? [],
    };
  };

  const handleSwitchBranch = async (branchName: string) => {
    if (!pipelineId || branchName === currentBranch) return;
    setIsOpen(false);

    // Check for uncommitted changes
    const isDirty = await checkDirtyState();
    if (isDirty) {
      // Show confirmation dialog
      setConfirmDialog({ targetBranch: branchName });
      return;
    }

    // No uncommitted changes — switch directly
    await switchBranch(pipelineId, branchName);
  };

  /** Handle "Discard changes" — switch without saving */
  const handleDiscard = async () => {
    if (!confirmDialog) return;
    const target = confirmDialog.targetBranch;
    setConfirmDialog(null);
    await switchBranch(pipelineId, target);
  };

  /** Handle "Save as draft" — save canvas state for current branch, then switch */
  const handleSaveAsDraft = async () => {
    if (!confirmDialog) return;
    const target = confirmDialog.targetBranch;
    setConfirmDialog(null);

    // Save current canvas state as draft for the CURRENT branch
    const canvasState = getCurrentCanvasState();
    await saveBranchDraft(pipelineId, currentBranch, canvasState.nodes, canvasState.edges);
    sonnerToast.success(`Draft saved for branch "${currentBranch}"`);

    // Now switch to the target branch
    await switchBranch(pipelineId, target);
  };

  /** Handle "Commit first" — open commit sidebar */
  const handleCommitFirst = () => {
    setConfirmDialog(null);
    openSidebar("commit");
  };

  const handlePull = async () => {
    if (!pipelineId) return;
    setIsOpen(false);
    await pull(pipelineId, currentBranch);
    const state = usePipelineGitStore.getState();
    if (state.conflictResolverOpen) {
      // Conflicts detected — they show in the modal overlay automatically
      // No need to open the sidebar
    } else if (state.syncStatus !== "error") {
      // Close any stale sidebar panel (e.g., previous conflict panel)
      usePipelineGitStore.getState().closeSidebar();
      sonnerToast.success("Pull complete — canvas updated");
    }
  };

  const handleOpenCommit = () => {
    setIsOpen(false);
    openSidebar("commit");
  };

  const handleOpenCompare = () => {
    setIsOpen(false);
    openSidebar("compare");
  };

  const handleOpenCreateBranch = () => {
    setIsOpen(false);
    openSidebar("create-branch");
  };

  const handleOpenHistory = () => {
    setIsOpen(false);
    openSidebar("history");
  };

  const handlePullRequest = async () => {
    if (!pipelineId || !currentBranch) return;
    setIsOpen(false);
    try {
      const { apiClient } = await import("@/lib/api/client");
      const defaultBranch = config?.defaultBranch || "main";
      const res = await apiClient.get<{ has_pr: boolean; url: string; action: string; provider: string }>(
        `/git-sync/${encodeURIComponent(pipelineId)}/pull-request-url`,
        { branch: currentBranch, target_branch: defaultBranch }
      );
      if (res.success && res.data?.url) {
        window.open(res.data.url, "_blank", "noopener,noreferrer");
      } else {
        sonnerToast.error(res.message || "Failed to get PR URL");
      }
    } catch {
      sonnerToast.error("Failed to get pull request URL");
    }
  };

  // If no git config, show static branch indicator (old behavior)
  if (!config) {
    return (
      <div className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant/50 cursor-not-allowed">
        <Icon name="fork_right" size={13} />
        {branch}
      </div>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      {/* Branch pill button */}
      <button
        type="button"
        onClick={handleOpen}
        className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
          isOpen
            ? "bg-primary/10 text-primary border border-primary/20"
            : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
        }`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <Icon name="fork_right" size={13} />
        <span>{currentBranch}</span>
        {syncStatus === "syncing" && (
          <Icon name="sync" size={11} className="animate-spin text-primary" />
        )}
        {syncStatus === "error" && (
          <Icon name="error" size={11} className="text-error" />
        )}
        <Icon name={isOpen ? "expand_less" : "expand_more"} size={13} />
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute top-full right-0 mt-1 z-50 w-[280px] rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-xl overflow-hidden">
          {/* Git operations */}
          <div className="py-1 border-b border-outline-variant/20">
            <GitMenuOption icon="commit" label="Commit changes" description="Create a snapshot of your changes." onClick={handleOpenCommit} />
            <GitMenuOption icon="cloud_download" label="Pull remote changes" description="Update your local branch with changes from the remote." onClick={handlePull} badge={pullBadge} />
            <GitMenuOption icon="compare_arrows" label="Compare changes" description="Compare local changes against another branch." onClick={handleOpenCompare} />
            <GitMenuOption icon="history" label="View commit history" description="View the commit history of your branch." onClick={handleOpenHistory} />
            <GitMenuOption icon="merge" label="Pull request" description={`Create or view PR for ${currentBranch}.`} onClick={handlePullRequest} />
          </div>

          {/* Branch operations */}
          <div className="py-1 border-b border-outline-variant/20">
            <GitMenuOption icon="add_circle" label="Create branch" description={`New branch from ${currentBranch}`} onClick={handleOpenCreateBranch} />
          </div>

          {/* Branch list with search and scroll */}
          <div className="py-1">
            <div className="px-3 py-1.5 text-[10px] font-medium text-on-surface-variant uppercase tracking-wider">
              Switch branch
            </div>
            {/* Search input */}
            <div className="px-3 pb-1.5">
              <input
                type="text"
                placeholder="Search branches..."
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-outline-variant/30 bg-surface-container-low text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
                autoFocus
              />
            </div>
            {/* Scrollable branch list */}
            <div className="max-h-[160px] overflow-y-auto">
              {branches.length === 0 && (
                <div className="flex items-center justify-center py-3 text-xs text-on-surface-variant gap-2">
                  <Icon name="sync" size={12} className="animate-spin" />
                  <span>Loading branches...</span>
                </div>
              )}
              {branches
                .filter((b) => b.name.toLowerCase().includes(branchSearch.toLowerCase()))
                .map((b) => (
                <button
                  key={b.name}
                  type="button"
                  onClick={() => handleSwitchBranch(b.name)}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition-colors ${
                    b.name === currentBranch
                      ? "bg-primary/5 text-primary font-medium"
                      : "text-on-surface hover:bg-surface-container-low"
                  }`}
                >
                  <Icon name={b.name === currentBranch ? "check" : "fork_right"} size={13} className={b.name === currentBranch ? "text-primary" : "text-on-surface-variant"} />
                  <span className="truncate flex-1">{b.name}</span>
                  {(b.ahead > 0 || b.behind > 0) && (
                    <span className="text-[10px] font-mono text-on-surface-variant">
                      {b.ahead > 0 && <span className="text-tertiary">↑{b.ahead}</span>}
                      {b.behind > 0 && <span className="text-error ml-1">↓{b.behind}</span>}
                    </span>
                  )}
                </button>
              ))}
              {branches.length > 0 && branches.filter((b) => b.name.toLowerCase().includes(branchSearch.toLowerCase())).length === 0 && (
                <div className="px-3 py-2 text-xs text-on-surface-variant">No matching branches</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Branch switch confirmation dialog */}
      {confirmDialog && (
        <BranchSwitchConfirmDialog
          currentBranch={currentBranch}
          targetBranch={confirmDialog.targetBranch}
          onDiscard={handleDiscard}
          onSaveAsDraft={handleSaveAsDraft}
          onCommitFirst={handleCommitFirst}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
    </div>
  );
}

/**
 * Confirmation dialog shown when switching branches with uncommitted changes.
 * Rendered as a portal to avoid z-index issues with the dropdown.
 */
function BranchSwitchConfirmDialog({
  currentBranch,
  targetBranch,
  onDiscard,
  onSaveAsDraft,
  onCommitFirst,
  onCancel,
}: {
  currentBranch: string;
  targetBranch: string;
  onDiscard: () => void;
  onSaveAsDraft: () => void;
  onCommitFirst: () => void;
  onCancel: () => void;
}) {
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      {/* Dialog */}
      <div className="relative bg-surface-container-lowest rounded-2xl shadow-2xl border border-outline-variant/30 w-[380px] p-5 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 rounded-lg bg-warning/10">
            <Icon name="warning" size={20} className="text-warning" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-on-surface">Uncommitted changes</h3>
            <p className="text-xs text-on-surface-variant mt-1">
              You have unsaved changes on <span className="font-medium">{currentBranch}</span>. What would you like to do before switching to <span className="font-medium">{targetBranch}</span>?
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onCommitFirst}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-primary text-on-primary text-xs font-medium hover:bg-primary/90 transition-colors"
          >
            <Icon name="commit" size={14} />
            Commit first
          </button>
          <button
            type="button"
            onClick={onSaveAsDraft}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-outline-variant/40 text-on-surface text-xs font-medium hover:bg-surface-container-low transition-colors"
          >
            <Icon name="save" size={14} />
            Save as draft
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-outline-variant/40 text-on-surface-variant text-xs font-medium hover:bg-error/5 hover:text-error hover:border-error/20 transition-colors"
          >
            <Icon name="delete" size={14} />
            Discard changes
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="absolute top-3 right-3 p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
          aria-label="Cancel"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>,
    document.body
  );
}

/** Single git menu option row */
function GitMenuOption({ icon, label, description, onClick, disabled, badge }: {
  icon: string;
  label: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-start gap-3 px-3 py-2.5 text-left hover:bg-surface-container-low transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <Icon name={icon} size={16} className="text-on-surface-variant mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-on-surface flex items-center gap-2">
          {label}
          {badge != null && badge > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-primary text-on-primary">
              {badge}
            </span>
          )}
        </div>
        <div className="text-[10px] text-on-surface-variant leading-tight">{description}</div>
      </div>
    </button>
  );
}
