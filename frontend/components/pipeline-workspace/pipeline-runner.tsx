"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { TaskStatus, ExecutionMetrics } from "@/lib/pipeline-workspace/types";

// ── Task status visual config ───────────────────────────────────────────────

const taskStatusConfig: Record<TaskStatus, { icon: string; color: string; label: string; animate?: string }> = {
  pending:           { icon: "schedule",     color: "text-on-surface-variant", label: "Pending" },
  running:           { icon: "sync",         color: "text-primary",            label: "Running...", animate: "animate-spin" },
  success:           { icon: "check_circle", color: "text-tertiary",           label: "Success" },
  failed:            { icon: "error",        color: "text-error",              label: "Failed" },
  skipped:           { icon: "skip_next",    color: "text-on-surface-variant", label: "Skipped" },
  dry_run_completed: { icon: "science",      color: "text-blue-500",           label: "Dry Run Complete" },
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

const tagColors: Record<string, string> = {
  INFO: "text-accent",
  SUCC: "text-tertiary",
  WARN: "text-amber-600 dark:text-amber-400",
  WARNING: "text-amber-600 dark:text-amber-400",
  ERR: "text-error",
  ERROR: "text-error",
  DBT: "text-secondary",
  SKIP: "text-on-surface-variant",
};

// ── Component ───────────────────────────────────────────────────────────────

type RunnerTab = "logs" | "metrics" | "data-preview" | "variables";

export function PipelineRunner() {
  // Workspace store — UI state only (runner panel open/close, collapse, height)
  const {
    runnerOpen,
    runnerMode,
    closeRunner,
    toggleRunnerCollapsed,
    runnerCollapsed,
    runnerHeight,
    setRunnerHeight,
  } = useWorkspaceStore();

  // Pipeline execution store — real execution state from API
  const {
    currentExecution,
    logs: executionLogs,
    executionMetrics,
    dataPreview,
    loading: executionLoading,
    error: executionError,
    executePipeline,
    cancelRun,
    pauseRun,
    resumeRun,
    retryRun,
    reset: resetExecution,
  } = usePipelineExecutionStore();

  // Current pipeline ID from builder store
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  const [activeTab, setActiveTab] = useState<RunnerTab>("logs");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Elapsed timer ─────────────────────────────────────────────────────
  useEffect(() => {
    if (currentExecution && currentExecution.phase === "running") {
      const startTime = new Date(currentExecution.startedAt).getTime();
      elapsedTimerRef.current = setInterval(() => {
        const now = Date.now();
        setElapsed(Math.floor((now - startTime) / 1000));
      }, 1000);
    } else if (currentExecution && (currentExecution.phase === "completed" || currentExecution.phase === "failed" || currentExecution.phase === "paused")) {
      if (elapsedTimerRef.current) {
        clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
    }

    return () => {
      if (elapsedTimerRef.current) {
        clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
    };
  }, [currentExecution?.phase, currentExecution?.startedAt, currentExecution]);

  // ── Drag-to-resize handle ───────────────────────────────────────────────
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);

    const startY = e.clientY;
    const startHeight = runnerHeight;

    const handleMouseMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      setRunnerHeight(startHeight + delta);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }, [runnerHeight, setRunnerHeight]);

  // Auto-scroll logs
  useEffect(() => {
    if (logsEndRef.current && activeTab === "logs") {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [executionLogs, activeTab]);

  // Auto-select the running/latest task
  useEffect(() => {
    if (!currentExecution) return;
    const running = currentExecution.tasks.find((t) => t.status === "running");
    if (running) {
      setSelectedTaskId(running.id);
    } else {
      const lastDone = [...currentExecution.tasks].reverse().find((t) => t.status === "success" || t.status === "failed");
      if (lastDone) setSelectedTaskId(lastDone.id);
    }
  }, [currentExecution?.tasks, currentExecution]);

  // Fetch metrics and preview when execution completes
  useEffect(() => {
    if (currentExecution?.phase === "completed" && currentPipelineId) {
      const { fetchMetrics, fetchPreview } = usePipelineExecutionStore.getState();
      fetchMetrics(currentPipelineId, currentExecution.id);
      fetchPreview(currentPipelineId, currentExecution.id);
    }
  }, [currentExecution?.phase, currentExecution?.id, currentPipelineId]);

  if (!runnerOpen || !currentExecution) return null;

  const isComplete = currentExecution.phase === "completed";
  const isFailed = currentExecution.phase === "failed";
  const isPaused = currentExecution.phase === "paused";
  const isRunning = currentExecution.phase === "running";

  const completedTasks = currentExecution.tasks.filter((t) => t.status === "success").length;
  const totalTasks = currentExecution.tasks.length;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const executionId = currentExecution.id.slice(0, 12);

  // ── Logs from execution store ─────────────────────────────────────────
  const allLogs = executionLogs.map((log) => ({
    timestamp: log.timestamp,
    tag: log.tag,
    message: log.message,
    node_id: log.node_id,
    node_name: log.node_name,
  }));

  const filteredLogs = logFilter
    ? allLogs.filter((l) => {
        const filter = logFilter.toLowerCase();
        return (
          l.message.toLowerCase().includes(filter) ||
          l.tag.toLowerCase().includes(filter) ||
          (l.node_name?.toLowerCase().includes(filter) ?? false) ||
          (l.node_id?.toLowerCase().includes(filter) ?? false)
        );
      })
    : allLogs;

  // ── Metrics from execution store ──────────────────────────────────────
  const metricsData: ExecutionMetrics | null = executionMetrics;

  // ── Data preview from execution store ───────────────────────────────
  const executionDataPreview = dataPreview;

  // Status label
  const statusLabel = isComplete ? "Completed" : isFailed ? "Failed" : isPaused ? "Paused" : executionLoading ? "Starting..." : "Running";
  const statusDot = isComplete ? "bg-tertiary" : isFailed ? "bg-error" : isPaused ? "bg-amber-500" : "bg-primary animate-pulse";

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleStop = async () => {
    if (currentPipelineId && currentExecution) {
      await cancelRun(currentPipelineId, currentExecution.id);
    }
  };

  const handleReRun = async () => {
    if (currentPipelineId && runnerMode) {
      resetExecution();
      await executePipeline(currentPipelineId, { dry_run: runnerMode === "dry-run" });
    }
  };

  const handlePauseResume = async () => {
    if (!currentPipelineId || !currentExecution) return;
    if (isPaused) {
      await resumeRun(currentPipelineId, currentExecution.id);
    } else if (isRunning) {
      await pauseRun(currentPipelineId, currentExecution.id);
    }
  };

  const handleClose = () => {
    // Only reset execution state if the pipeline is NOT actively running, paused, or failed.
    // For running/paused: preserves status so the topbar shows the indicator.
    // For failed: preserves status so the topbar shows "Retry from Failed" button.
    if (!isRunning && !isPaused && !isFailed) {
      resetExecution();
    }
    closeRunner();
    // Deselect all nodes so the right-side config panel closes
    useWorkspaceStore.setState({
      configSidebarOpen: false,
      selectedNodeIds: new Set(),
    });
  };

  const handleRetryFromFailed = async () => {
    if (currentPipelineId && currentExecution) {
      await retryRun(currentPipelineId, currentExecution.id, { fromFailed: true });
    }
  };

  return (
    <div
      ref={containerRef}
      className={`absolute bottom-3 left-3 right-3 z-30 bg-surface-container-lowest border border-outline/40 rounded-xl shadow-sm flex flex-col overflow-hidden ${isDragging ? "" : "transition-all duration-200"}`}
      style={{ height: runnerCollapsed ? 48 : runnerHeight }}
    >
      {/* ── Drag handle (top edge) ─────────────────────────────────────── */}
      {!runnerCollapsed && (
        <div
          className="h-1.5 shrink-0 cursor-row-resize group flex items-center justify-center hover:bg-primary/10 active:bg-primary/20 transition-colors rounded-t-xl"
          onMouseDown={handleResizeStart}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize runner panel"
          aria-valuenow={runnerHeight}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") { e.preventDefault(); setRunnerHeight(runnerHeight + 40); }
            if (e.key === "ArrowDown") { e.preventDefault(); setRunnerHeight(runnerHeight - 40); }
          }}
        >
          <div className="w-8 h-0.5 bg-outline-variant group-hover:bg-primary group-active:bg-primary rounded-full transition-colors" />
        </div>
      )}
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline/30 shrink-0">
        <div className="flex items-center gap-3">
          <Icon
            name={isComplete ? "check_circle" : isFailed ? "error" : isPaused ? "pause_circle" : "play_circle"}
            size={20}
            filled
            className={isComplete ? "text-tertiary" : isFailed ? "text-error" : isPaused ? "text-amber-500" : "text-primary"}
          />
          <div>
            <span className="font-headline text-sm font-semibold text-on-surface">Pipeline Runner</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
              <span className="font-medium text-xs text-on-surface-variant">
                {statusLabel}
              </span>
              <span className="text-on-surface-variant/40">·</span>
              <span className="font-mono text-[10px] text-on-surface-variant">
                {executionId}
              </span>
              <span className="text-on-surface-variant/40">·</span>
              <span className="font-mono text-[10px] text-on-surface-variant">
                {formatElapsed(elapsed)}
              </span>
              {executionError && (
                <>
                  <span className="text-on-surface-variant/40">·</span>
                  <span className="font-medium text-xs text-error">
                    {executionError}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mode indicator */}
          <span className={`font-medium text-[10px] px-2 py-0.5 rounded-md ${
            runnerMode === "run"
              ? "text-primary bg-primary/10"
              : "text-on-surface-variant bg-surface-container-low"
          }`}>
            {runnerMode === "dry-run" ? "Dry Run" : "Full Run"}
          </span>

          {/* Toolbar buttons */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handlePauseResume}
              disabled={!isRunning && !isPaused}
              className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-on-surface-variant disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
              aria-label={isPaused ? "Resume execution" : "Pause execution"}
            >
              <Icon name={isPaused ? "play_arrow" : "pause"} size={14} />
            </button>
            <button
              type="button"
              onClick={handleStop}
              disabled={!isRunning && !isPaused}
              className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-error disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
              aria-label="Cancel execution"
            >
              <Icon name="stop" size={14} />
            </button>
            <button
              type="button"
              onClick={handleReRun}
              disabled={isRunning || isPaused}
              className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-on-surface-variant disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
              aria-label="Re-run execution"
            >
              <Icon name="refresh" size={14} />
            </button>
            {/* Retry from Failed — shown only when pipeline failed */}
            {isFailed && (
              <button
                type="button"
                onClick={handleRetryFromFailed}
                disabled={executionLoading}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-error/10 hover:bg-error/20 transition-colors text-error text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label="Retry from failed step"
                title="Retry from the failed step (skip completed steps)"
              >
                <Icon name="replay" size={14} />
                <span>Retry from Failed</span>
              </button>
            )}
          </div>

          {/* Collapse / Expand */}
          <button
            type="button"
            onClick={toggleRunnerCollapsed}
            className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-on-surface-variant"
            aria-label={runnerCollapsed ? "Expand runner" : "Collapse runner"}
          >
            <Icon name={runnerCollapsed ? "expand_less" : "expand_more"} size={14} />
          </button>

          {/* Close */}
          <button type="button" onClick={handleClose} className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-on-surface-variant" aria-label="Close runner">
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      {/* ── Progress bar ───────────────────────────────────────────────── */}
      <div className="h-0.5 bg-outline/20 shrink-0 relative">
        <div
          className={`h-full transition-all duration-700 ${isComplete ? "bg-tertiary" : isFailed ? "bg-error" : isPaused ? "bg-amber-500" : "bg-primary"}`}
          style={{ width: `${isRunning || isPaused ? Math.max(5, progressPct * 0.9 + 10) : 100}%` }}
        />
      </div>

      {/* ── Body: Task sidebar + Logs/Metrics ──────────────────────────── */}
      {!runnerCollapsed && (
        <div className="flex-1 flex overflow-hidden">
          {/* ── Left: Task Status sidebar ──────────────────────────────── */}
          <div className="w-56 border-r border-outline/20 bg-surface-container-lowest flex flex-col shrink-0 overflow-y-auto">
            <div className="px-3 py-2 border-b border-outline/20">
              <span className="font-medium text-sm text-on-surface-variant">
                Task Status
              </span>
            </div>
            <div className="flex-1 py-1">
              {currentExecution.tasks.map((task) => {
                const cfg = taskStatusConfig[task.status];
                const isSelected = selectedTaskId === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSelectedTaskId(task.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors border-l-2 ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-transparent hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        name={cfg.icon}
                        size={16}
                        filled={task.status === "success" || task.status === "failed"}
                        className={`${cfg.color} ${cfg.animate ?? ""} shrink-0`}
                      />
                      <div className="min-w-0">
                        <span className="font-headline text-sm text-on-surface block truncate">{task.name}</span>
                        <span className={`font-medium text-sm ${cfg.color}`}>
                          {cfg.label}
                        </span>
                      </div>
                    </div>
                    {task.duration && (
                      <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0 ml-2">
                        {task.duration}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Right: Logs / Metrics panel ────────────────────────────── */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Tab bar */}
            <div className="flex items-center justify-between px-4 py-1.5 border-b border-outline/20 shrink-0">
              <div className="flex items-center gap-1">
                {(["logs", "metrics", "data-preview", "variables"] as RunnerTab[]).map((tab) => {
                  const tabLabel = tab === "logs" ? "Live Logs"
                    : tab === "metrics" ? "Metrics"
                    : tab === "data-preview" ? "Data Preview"
                    : "Variables";
                  const tabIcon = tab === "logs" ? "terminal"
                    : tab === "metrics" ? "monitoring"
                    : tab === "data-preview" ? "table_view"
                    : "data_object";
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`flex items-center gap-1 px-3 py-1 font-medium text-sm transition-colors ${
                        activeTab === tab
                          ? "text-primary border-b-2 border-primary"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <Icon name={tabIcon} size={12} />
                      {tabLabel}
                    </button>
                  );
                })}
              </div>

              {/* Log toolbar */}
              {activeTab === "logs" && (
                <div className="flex items-center gap-2">
                  {/* Filter */}
                  <div className="relative">
                    <Icon name="filter_list" size={14} className="absolute left-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <input
                      value={logFilter}
                      onChange={(e) => setLogFilter(e.target.value)}
                      placeholder="Filter logs..."
                      aria-label="Filter log lines by message or tag"
                      className="pl-6 pr-2 py-0.5 w-36 bg-surface border border-outline/30 rounded text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                    />
                  </div>
                  {/* Copy logs */}
                  <button
                    type="button"
                    onClick={() => {
                      const text = allLogs.map((l) => `${l.timestamp} [${l.tag}]${l.node_name ? ` ${l.node_name}` : ""} ${l.message}`).join("\n");
                      navigator.clipboard.writeText(text);
                    }}
                    className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
                    aria-label="Copy logs"
                  >
                    <Icon name="download" size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto">
              {activeTab === "logs" && (
                <div className="font-mono text-xs leading-relaxed">
                  {filteredLogs.map((line, i) => {
                    // Format timestamp to HH:MM:SS
                    let formattedTime = line.timestamp;
                    try {
                      const d = new Date(line.timestamp);
                      if (!isNaN(d.getTime())) {
                        formattedTime = `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}`;
                      }
                    } catch { /* keep raw */ }

                    return (
                      <div
                        key={i}
                        className={`flex gap-3 px-4 py-0.5 hover:bg-surface-container-low/50 transition-colors ${
                          line.tag === "DBT" ? "border-l-2 border-purple-500 bg-surface/30" : ""
                        } ${line.tag === "ERR" || line.tag === "ERROR" ? "bg-error/5" : ""}`}
                      >
                        <span className="text-on-surface-variant shrink-0 select-none w-16 whitespace-nowrap">{formattedTime}</span>
                        <span className={`shrink-0 w-20 whitespace-nowrap font-bold ${tagColors[line.tag] ?? "text-on-surface-variant"}`}>
                          [{line.tag}]
                        </span>
                        <span className="shrink-0 w-32 whitespace-nowrap truncate text-cyan-600 dark:text-cyan-400 font-medium">
                          {line.node_name ?? ""}
                        </span>
                        <span className={line.tag === "ERR" || line.tag === "ERROR" ? "text-error font-medium" : "text-on-surface"}>{line.message}</span>
                      </div>
                    );
                  })}
                  {isRunning && (
                    <div className="flex gap-3 px-4 py-0.5">
                      <span className="text-on-surface-variant shrink-0 w-16" />
                      <span className="text-primary animate-pulse">▌</span>
                    </div>
                  )}
                  <div ref={logsEndRef} />
                </div>
              )}

              {activeTab === "metrics" && (
                <div className="p-4 space-y-4">
                  {metricsData ? (
                    <>
                      {/* Summary row */}
                      <div className="grid grid-cols-3 gap-3">
                        <div className="border border-outline/20 rounded-lg p-3">
                          <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Extracted</span>
                          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(metricsData.rowsExtracted ?? 0).toLocaleString()}</span>
                        </div>
                        <div className="border border-outline/20 rounded-lg p-3">
                          <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Transformed</span>
                          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(metricsData.rowsTransformed ?? 0).toLocaleString()}</span>
                        </div>
                        <div className="border border-outline/20 rounded-lg p-3">
                          <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Loaded</span>
                          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(metricsData.rowsLoaded ?? 0).toLocaleString()}</span>
                        </div>
                      </div>

                      {/* Per-step duration breakdown */}
                      <div>
                        <span className="font-medium text-sm text-on-surface-variant block mb-2">Per-Step Duration Breakdown</span>
                        <div className="border border-outline/20 rounded-lg overflow-hidden">
                          {/* Header */}
                          <div className="grid grid-cols-[1fr_120px_120px] gap-2 px-3 py-2 bg-surface-container-low border-b border-outline/20">
                            <span className="font-medium text-sm text-on-surface-variant">Step</span>
                            <span className="font-medium text-sm text-on-surface-variant text-right">Duration</span>
                            <span className="font-medium text-sm text-on-surface-variant text-right">% of Total</span>
                          </div>
                          {/* Rows */}
                          {(metricsData.stepDurations ?? []).map((step, idx) => {
                            const totalMs = (metricsData.stepDurations ?? []).reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
                            const pct = totalMs > 0 ? (((step.durationMs ?? 0) / totalMs) * 100).toFixed(1) : "0.0";
                            const durationSec = ((step.durationMs ?? 0) / 1000).toFixed(1);
                            return (
                              <div key={idx} className="grid grid-cols-[1fr_120px_120px] gap-2 px-3 py-2 border-b border-outline/20 last:border-b-0 items-center">
                                <span className="text-sm text-on-surface">{step.step}</span>
                                <span className="font-mono text-sm text-on-surface-variant text-right">{durationSec}s</span>
                                <span className="font-mono text-sm text-on-surface-variant text-right">{pct}%</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Total time */}
                      <div className="flex items-center justify-between px-3 py-2 border border-outline/20 bg-surface-container-lowest">
                        <span className="font-medium text-sm text-on-surface-variant">Total Elapsed</span>
                        <span className="font-mono text-sm text-on-surface">{formatElapsed(elapsed)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-center h-32 text-on-surface-variant">
                      <div className="text-center">
                        <Icon name="monitoring" size={32} className="mx-auto mb-2 text-on-surface-variant/50" />
                        <span className="font-medium text-sm">
                          {isRunning ? "Metrics will appear once execution completes..." : "No metrics available"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "variables" && (
                <div className="p-4 space-y-4 overflow-y-auto">
                  {executionMetrics?.variableResults && Object.keys(executionMetrics.variableResults).length > 0 ? (
                    Object.entries(executionMetrics.variableResults).map(([varName, varValue]) => (
                      <div key={varName} className="border border-outline/20 rounded-lg overflow-hidden">
                        {/* Variable header */}
                        <div className="flex items-center justify-between px-3 py-2 bg-surface-container-low border-b border-outline/20">
                          <div className="flex items-center gap-2">
                            <Icon name={Array.isArray(varValue) ? "table_chart" : "data_object"} size={14} className="text-primary" />
                            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface font-semibold">{varName}</span>
                          </div>
                          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                            {Array.isArray(varValue) ? `grid · ${varValue.length} rows` : "scalar"}
                          </span>
                        </div>

                        {/* Grid variable — table view */}
                        {Array.isArray(varValue) && varValue.length > 0 ? (
                          <div className="overflow-x-auto max-h-60">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="bg-surface-container-low border-b border-outline/20">
                                  <th className="px-3 py-1.5 text-left font-label text-[10px] uppercase tracking-widest text-on-surface-variant w-8">#</th>
                                  {Object.keys(varValue[0] as Record<string, unknown>).map((col) => (
                                    <th key={col} className="px-3 py-1.5 text-left font-label text-[10px] uppercase tracking-widest text-on-surface-variant">{col}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {(varValue as Record<string, unknown>[]).map((row, idx) => (
                                  <tr key={idx} className="border-b border-outline/20 last:border-b-0 hover:bg-surface-container-low/40 transition-colors">
                                    <td className="px-3 py-1.5 font-mono text-xs text-on-surface-variant">{idx + 1}</td>
                                    {Object.values(row).map((cell, ci) => (
                                      <td key={ci} className="px-3 py-1.5 font-mono text-xs text-on-surface whitespace-nowrap">
                                        {cell === null || cell === undefined
                                          ? <span className="text-on-surface-variant/50 italic">NULL</span>
                                          : String(cell)}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : Array.isArray(varValue) && varValue.length === 0 ? (
                          <div className="px-3 py-4 text-center font-label text-[length:var(--text-label-sm)] text-on-surface-variant">No rows captured</div>
                        ) : (
                          /* Scalar variable */
                          <div className="px-3 py-2 font-mono text-sm text-on-surface">
                            {typeof varValue === "object" && varValue !== null && "error" in varValue
                              ? <span className="text-error">{String((varValue as Record<string, unknown>).error)}</span>
                              : String(varValue)}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center h-32 gap-2 text-on-surface-variant">
                      <Icon name="data_object" size={24} className="opacity-40" />
                      <span className="font-label text-[length:var(--text-label-sm)]">
                        {isRunning ? "Variable results will appear after execution..." : "No variable results for this run."}
                      </span>
                      <span className="font-label text-[10px] text-on-surface-variant/60">Configure scalar or grid variables in the Post-processing section of any node.</span>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "data-preview" && (
                <div className="p-4">
                  {executionDataPreview ? (
                    <div className="border border-outline/20 rounded-lg overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-surface-container-low border-b border-outline/20">
                              <th className="px-3 py-2 text-left font-medium text-sm text-on-surface-variant w-10">#</th>
                              {executionDataPreview.columns.map((col) => (
                                <th key={col} className="px-3 py-2 text-left font-medium text-sm text-on-surface-variant">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {executionDataPreview.rows.map((row, idx) => (
                              <tr key={idx} className="border-b border-outline/20 last:border-b-0 hover:bg-surface-container-low/50">
                                <td className="px-3 py-1.5 font-mono text-xs text-on-surface-variant">{(executionDataPreview.offset ?? 0) + idx + 1}</td>
                                {executionDataPreview.columns.map((col) => (
                                  <td key={col} className="px-3 py-1.5 font-mono text-xs text-on-surface whitespace-nowrap">
                                    {row[col] === null || row[col] === undefined
                                      ? <span className="text-on-surface-variant/50 italic">NULL</span>
                                      : typeof row[col] === "boolean"
                                      ? <span className={row[col] ? "text-tertiary" : "text-error"}>{String(row[col])}</span>
                                      : String(row[col])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {/* Pagination footer */}
                      <div className="px-3 py-2 bg-surface border-t border-outline/20 flex items-center justify-between">
                        <span className="font-medium text-sm text-on-surface-variant">
                          Showing {(executionDataPreview.offset ?? 0) + 1}–{(executionDataPreview.offset ?? 0) + executionDataPreview.rows.length} of {executionDataPreview.totalCount ?? executionDataPreview.rows.length} rows
                          {" · "}{executionDataPreview.columns.length} columns
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!executionDataPreview.offset || executionDataPreview.offset === 0}
                            onClick={() => {
                              if (currentPipelineId && currentExecution) {
                                const newOffset = Math.max(0, (executionDataPreview.offset ?? 0) - (executionDataPreview.limit ?? 50));
                                usePipelineExecutionStore.getState().fetchPreviewPage(
                                  currentPipelineId, currentExecution.id, newOffset, executionDataPreview.limit ?? 50
                                );
                              }
                            }}
                            className="p-1 text-on-surface-variant hover:text-on-surface disabled:text-on-surface-variant/30 disabled:cursor-not-allowed transition-colors"
                            aria-label="Previous page"
                          >
                            <Icon name="chevron_left" size={16} />
                          </button>
                          <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant px-2">
                            Page {Math.floor((executionDataPreview.offset ?? 0) / (executionDataPreview.limit ?? 50)) + 1} of {Math.ceil((executionDataPreview.totalCount ?? 1) / (executionDataPreview.limit ?? 50))}
                          </span>
                          <button
                            type="button"
                            disabled={!executionDataPreview.hasMore}
                            onClick={() => {
                              if (currentPipelineId && currentExecution) {
                                const newOffset = (executionDataPreview.offset ?? 0) + (executionDataPreview.limit ?? 50);
                                usePipelineExecutionStore.getState().fetchPreviewPage(
                                  currentPipelineId, currentExecution.id, newOffset, executionDataPreview.limit ?? 50
                                );
                              }
                            }}
                            className="p-1 text-on-surface-variant hover:text-on-surface disabled:text-on-surface-variant/30 disabled:cursor-not-allowed transition-colors"
                            aria-label="Next page"
                          >
                            <Icon name="chevron_right" size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-32 text-on-surface-variant">
                      <div className="text-center">
                        <Icon name="table_view" size={32} className="mx-auto mb-2 text-on-surface-variant/50" />
                        <span className="font-medium text-sm">
                          {isRunning ? "Data preview will appear after execution..." : "No data preview available yet."}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
