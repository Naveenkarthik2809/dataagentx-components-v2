"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { TaskStatus } from "@/lib/pipeline-workspace/types";

// ── Task status visual config ───────────────────────────────────────────────

const taskStatusConfig: Record<TaskStatus, { icon: string; color: string; label: string; animate?: string }> = {
  pending: { icon: "schedule", color: "text-on-surface-variant", label: "Pending" },
  running: { icon: "sync", color: "text-primary", label: "Running...", animate: "animate-spin" },
  success: { icon: "check_circle", color: "text-tertiary", label: "Success" },
  failed: { icon: "error", color: "text-error", label: "Failed" },
  skipped: { icon: "skip_next", color: "text-on-surface-variant", label: "Skipped" },
};

// ── Timestamped log lines per task (simulating real Airflow logs) ────────────

interface LogLine {
  timestamp: string;
  tag: "INFO" | "SUCC" | "WARN" | "ERR" | "DBT";
  message: string;
}

const taskLogs: Record<string, LogLine[]> = {
  "task-extract": [
    { timestamp: "14:02:10.123", tag: "INFO", message: "Starting execution run_7829a_b for pipeline Customer ETL Pipeline..." },
    { timestamp: "14:02:11.450", tag: "INFO", message: "Task 'Extract' queued." },
    { timestamp: "14:02:15.802", tag: "INFO", message: "Task 'Extract' running. Connecting to PostgresDB..." },
    { timestamp: "14:02:45.110", tag: "INFO", message: "Extracting from table: users (145,230 rows)" },
    { timestamp: "14:03:12.340", tag: "INFO", message: "Extracting from table: orders (892,410 rows)" },
    { timestamp: "14:03:27.891", tag: "SUCC", message: "Task 'Extract' completed successfully. 1,037,640 rows extracted." },
  ],
  "task-transform": [
    { timestamp: "14:03:28.100", tag: "INFO", message: "Task 'Transform' queued." },
    { timestamp: "14:03:30.422", tag: "INFO", message: "Task 'Transform' running. Executing dbt run -m clean_events..." },
    { timestamp: "14:04:12.005", tag: "DBT", message: "Running model clean_events (1/1)" },
    { timestamp: "14:04:45.230", tag: "INFO", message: "Running deduplication on email column (keep: last)" },
    { timestamp: "14:04:52.110", tag: "INFO", message: "Removed 3,130 duplicate records" },
    { timestamp: "14:05:10.111", tag: "DBT", message: "Executing SQL: SELECT * FROM raw_events WHERE event_date >= '2023-10-01'..." },
    { timestamp: "14:05:38.200", tag: "INFO", message: "Handling nulls in shipping_address (strategy: static, value: N/A)" },
    { timestamp: "14:05:45.890", tag: "INFO", message: "Replaced 12,450 null values" },
    { timestamp: "14:06:05.442", tag: "DBT", message: "Applying schema transformations..." },
    { timestamp: "14:06:12.770", tag: "SUCC", message: "Task 'Transform' completed. 889,280 rows produced." },
  ],
  "task-load": [
    { timestamp: "14:06:13.100", tag: "INFO", message: "Task 'Load' queued." },
    { timestamp: "14:06:15.200", tag: "INFO", message: "Task 'Load' running. Target: warehouse_db.marts.dim_customers" },
    { timestamp: "14:06:15.500", tag: "INFO", message: "Materialization: TABLE (overwrite)" },
    { timestamp: "14:06:30.800", tag: "INFO", message: "Loading 142,100 rows..." },
    { timestamp: "14:07:02.100", tag: "SUCC", message: "Load complete. 142,100 rows written to marts.dim_customers." },
  ],
  "task-pii": [
    { timestamp: "14:07:03.000", tag: "INFO", message: "Task 'PII Masking' queued." },
    { timestamp: "14:07:05.100", tag: "INFO", message: "Scanning for PII columns..." },
    { timestamp: "14:07:06.200", tag: "WARN", message: "Found 3 PII columns: email, full_name, phone" },
    { timestamp: "14:07:10.300", tag: "INFO", message: "Masking email with SHA-256 hash" },
    { timestamp: "14:07:15.400", tag: "INFO", message: "Masking full_name with partial mask" },
    { timestamp: "14:07:18.500", tag: "INFO", message: "Masking phone with full mask" },
    { timestamp: "14:07:22.600", tag: "SUCC", message: "PII masking complete. 3 columns masked." },
  ],
  "task-validate": [
    { timestamp: "14:07:23.000", tag: "INFO", message: "Task 'Validate' queued." },
    { timestamp: "14:07:25.100", tag: "INFO", message: "Running validation checks..." },
    { timestamp: "14:07:28.200", tag: "SUCC", message: "✓ Not-null check on customer_id: PASSED" },
    { timestamp: "14:07:30.300", tag: "SUCC", message: "✓ Unique check on email_hash: PASSED" },
    { timestamp: "14:07:32.400", tag: "SUCC", message: "✓ Row count check: 142,100 (expected ≥ 140,000): PASSED" },
    { timestamp: "14:07:34.500", tag: "SUCC", message: "All 3 validation checks passed." },
  ],
};

// ── Mock payload data ───────────────────────────────────────────────────────

const mockPayload = {
  pipeline_id: "pip-0001-0002-0003",
  execution_id: "run_7829a_b",
  mode: "full_run",
  config: {
    source: "production_db.public",
    target: "warehouse_db.marts.dim_customers",
    materialization: "table",
    transforms: ["deduplication", "null_handling", "join", "pii_masking"],
  },
  stats: {
    rows_extracted: 1037640,
    rows_transformed: 889280,
    rows_loaded: 142100,
    pii_columns_masked: 3,
    validations_passed: 3,
  },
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
  INFO: "text-on-surface-variant",
  SUCC: "text-tertiary",
  WARN: "text-tertiary-container",
  ERR: "text-error",
  DBT: "text-primary",
};

// ── Component ───────────────────────────────────────────────────────────────

type RunnerTab = "logs" | "metrics";

export function PipelineRunner() {
  const {
    runnerOpen, runnerMode, execution,
    closeRunner, stopExecution, toggleRunnerCollapsed,
    runnerCollapsed, runnerHeight, setRunnerHeight, runnerElapsed,
  } = useWorkspaceStore();

  const [activeTab, setActiveTab] = useState<RunnerTab>("logs");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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
  }, [execution?.tasks, activeTab]);

  // Auto-select the running/latest task
  useEffect(() => {
    if (!execution) return;
    const running = execution.tasks.find((t) => t.status === "running");
    if (running) {
      setSelectedTaskId(running.id);
    } else {
      const lastDone = [...execution.tasks].reverse().find((t) => t.status === "success" || t.status === "failed");
      if (lastDone) setSelectedTaskId(lastDone.id);
    }
  }, [execution?.tasks, execution]);

  if (!runnerOpen || !execution) return null;

  const isComplete = execution.phase === "completed";
  const isFailed = execution.phase === "failed";
  const isRunning = !isComplete && !isFailed;

  const completedTasks = execution.tasks.filter((t) => t.status === "success").length;
  const totalTasks = execution.tasks.length;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const executionId = execution.id.slice(0, 12);

  // Gather all log lines (filtered by selected task or all)
  const allLogs: LogLine[] = [];
  for (const task of execution.tasks) {
    if (task.status === "pending") continue;
    const lines = taskLogs[task.id] ?? [];
    allLogs.push(...lines);
  }
  const filteredLogs = logFilter
    ? allLogs.filter((l) => l.message.toLowerCase().includes(logFilter.toLowerCase()) || l.tag.toLowerCase().includes(logFilter.toLowerCase()))
    : allLogs;

  // Status label
  const statusLabel = isComplete ? "Completed" : isFailed ? "Failed" : "Running";
  const statusDot = isComplete ? "bg-tertiary" : isFailed ? "bg-error" : "bg-primary animate-pulse";

  return (
    <div
      ref={containerRef}
      className={`border-t border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden ${isDragging ? "" : "transition-all duration-200"}`}
      style={{ height: runnerCollapsed ? 48 : runnerHeight }}
    >
      {/* ── Drag handle (top edge) ─────────────────────────────────────── */}
      {!runnerCollapsed && (
        <div
          className="h-1.5 shrink-0 cursor-row-resize group flex items-center justify-center hover:bg-primary/10 active:bg-primary/20 transition-colors"
          onMouseDown={handleResizeStart}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize runner panel"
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
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant bg-surface-container-low shrink-0">
        <div className="flex items-center gap-3">
          <Icon
            name={isComplete ? "check_circle" : isFailed ? "error" : "play_circle"}
            size={24}
            filled
            className={isComplete ? "text-tertiary" : isFailed ? "text-error" : "text-primary"}
          />
          <div>
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">Pipeline Runner</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`w-2 h-2 ${statusDot}`} style={{ borderRadius: "50%" }} />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {statusLabel}
              </span>
              <span className="text-on-surface-variant">·</span>
              <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                Execution ID: {executionId}
              </span>
              <span className="text-on-surface-variant">·</span>
              <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                {formatElapsed(runnerElapsed)} elapsed
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Dry Run label */}
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {runnerMode === "dry-run" ? "Dry Run" : "Full Run"}
          </span>

          {/* Toolbar buttons */}
          <div className="flex items-center border border-outline-variant">
            {/* Split view (placeholder) */}
            <button type="button" className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant" aria-label="Split view">
              <Icon name="vertical_split" size={16} />
            </button>
            {/* Pause */}
            <button
              type="button"
              disabled={!isRunning}
              className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
              aria-label="Pause execution"
            >
              <Icon name="pause" size={16} />
            </button>
            {/* Stop */}
            <button
              type="button"
              onClick={stopExecution}
              disabled={!isRunning}
              className="p-1.5 hover:bg-surface-container-high transition-colors text-error disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
              aria-label="Stop execution"
            >
              <Icon name="stop" size={16} />
            </button>
            {/* Re-run (placeholder) */}
            <button type="button" className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant" aria-label="Re-run">
              <Icon name="refresh" size={16} />
            </button>
          </div>

          {/* Collapse / Expand */}
          <button
            type="button"
            onClick={toggleRunnerCollapsed}
            className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant"
            aria-label={runnerCollapsed ? "Expand runner" : "Collapse runner"}
          >
            <Icon name={runnerCollapsed ? "expand_less" : "expand_more"} size={16} />
          </button>

          {/* Close */}
          <button type="button" onClick={closeRunner} className="p-1.5 hover:bg-surface-container-high transition-colors text-on-surface-variant" aria-label="Close runner">
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>

      {/* ── Progress bar ───────────────────────────────────────────────── */}
      <div className="h-1 bg-surface-container-high shrink-0 relative">
        <div
          className={`h-full transition-all duration-700 ${isComplete ? "bg-tertiary" : isFailed ? "bg-error" : "bg-primary"}`}
          style={{ width: `${isRunning ? Math.max(5, progressPct * 0.9 + 10) : 100}%` }}
        />
        {/* Percentage label */}
        <span className="absolute right-2 -top-4 font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
          {isComplete ? "100" : progressPct}%
        </span>
      </div>

      {/* ── Body: Task sidebar + Logs/Payload ──────────────────────────── */}
      {!runnerCollapsed && (
        <div className="flex-1 flex overflow-hidden">
          {/* ── Left: Task Status sidebar ──────────────────────────────── */}
          <div className="w-56 border-r border-outline-variant bg-surface-container-low flex flex-col shrink-0 overflow-y-auto">
            <div className="px-3 py-2 border-b border-outline-variant">
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Task Status
              </span>
            </div>
            <div className="flex-1 py-1">
              {execution.tasks.map((task) => {
                const cfg = taskStatusConfig[task.status];
                const isSelected = selectedTaskId === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSelectedTaskId(task.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors border-l-2 ${
                      isSelected
                        ? "border-primary bg-surface-container-lowest"
                        : "border-transparent hover:bg-surface-container-high"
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
                        <span className={`font-label text-[length:var(--text-label-sm)] ${cfg.color}`}>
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

          {/* ── Right: Logs / Payload panel ────────────────────────────── */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Tab bar */}
            <div className="flex items-center justify-between px-4 py-1.5 border-b border-outline-variant shrink-0">
              <div className="flex items-center gap-1">
                {(["logs", "metrics"] as RunnerTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`flex items-center gap-1 px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                      activeTab === tab
                        ? "text-primary border-b-2 border-primary"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <Icon name={tab === "logs" ? "terminal" : "monitoring"} size={12} />
                    {tab === "logs" ? "Live Logs" : "Metrics"}
                  </button>
                ))}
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
                      className="pl-6 pr-2 py-0.5 w-36 bg-surface-container-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                    />
                  </div>
                  {/* Download */}
                  <button
                    type="button"
                    onClick={() => {
                      const text = allLogs.map((l) => `${l.timestamp} [${l.tag}] ${l.message}`).join("\n");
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
                  {filteredLogs.map((line, i) => (
                    <div
                      key={i}
                      className={`flex gap-3 px-4 py-0.5 hover:bg-surface-container-high/50 transition-colors ${
                        line.tag === "DBT" ? "border-l-2 border-primary bg-surface-container-low/30" : ""
                      }`}
                    >
                      <span className="text-on-surface-variant shrink-0 select-none w-24">{line.timestamp}</span>
                      <span className={`shrink-0 w-12 font-bold ${tagColors[line.tag] ?? "text-on-surface-variant"}`}>
                        [{line.tag}]
                      </span>
                      <span className="text-on-surface">{line.message}</span>
                    </div>
                  ))}
                  {isRunning && (
                    <div className="flex gap-3 px-4 py-0.5">
                      <span className="text-on-surface-variant shrink-0 w-24" />
                      <span className="text-primary animate-pulse">▌</span>
                    </div>
                  )}
                  <div ref={logsEndRef} />
                </div>
              )}

              {activeTab === "metrics" && (
                <div className="p-4 space-y-4">
                  {/* Summary row */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="border border-outline-variant p-3">
                      <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Rows Extracted</span>
                      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(1037640).toLocaleString()}</span>
                    </div>
                    <div className="border border-outline-variant p-3">
                      <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Rows Transformed</span>
                      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(889280).toLocaleString()}</span>
                    </div>
                    <div className="border border-outline-variant p-3">
                      <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Rows Loaded</span>
                      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{(142100).toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Per-step breakdown */}
                  <div>
                    <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">Step Breakdown</span>
                    <div className="border border-outline-variant">
                      {/* Header */}
                      <div className="grid grid-cols-[1fr_100px_120px] gap-2 px-3 py-2 bg-surface-container-high border-b border-outline-variant">
                        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Step</span>
                        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant text-right">Duration</span>
                        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant text-right">Rows</span>
                      </div>
                      {/* Rows */}
                      {execution.tasks.map((task) => {
                        const stepRows: Record<string, string> = {
                          "task-extract": "1,037,640",
                          "task-transform": "889,280",
                          "task-load": "142,100",
                          "task-pii": "142,100",
                          "task-validate": "142,100",
                        };
                        const cfg = taskStatusConfig[task.status];
                        return (
                          <div key={task.id} className="grid grid-cols-[1fr_100px_120px] gap-2 px-3 py-2 border-b border-outline-variant/50 last:border-b-0 items-center">
                            <div className="flex items-center gap-2">
                              <Icon name={cfg.icon} size={14} filled={task.status === "success" || task.status === "failed"} className={`${cfg.color} ${cfg.animate ?? ""}`} />
                              <span className="text-sm text-on-surface">{task.name}</span>
                            </div>
                            <span className="font-mono text-sm text-on-surface-variant text-right">{task.duration ?? "—"}</span>
                            <span className="font-mono text-sm text-on-surface text-right">{stepRows[task.id] ?? "—"}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Total time */}
                  <div className="flex items-center justify-between px-3 py-2 border border-outline-variant bg-surface-container-low">
                    <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Total Elapsed</span>
                    <span className="font-mono text-sm text-on-surface">{formatElapsed(runnerElapsed)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
