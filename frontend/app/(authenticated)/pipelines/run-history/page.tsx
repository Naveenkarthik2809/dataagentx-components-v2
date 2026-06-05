"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { Pagination } from "@/components/ui/pagination";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { WorkspaceModal, ModalCancelButton } from "@/components/pipeline-workspace/workspace-modal";
import { useUrlState } from "@/hooks/use-url-state";
import {
  usePipelineRunsStore,
  type PipelineRun,
  type RunStatus,
} from "@/stores/pipeline-runs-store";
import { apiClient } from "@/lib/api/client";

// ── URL state schema ─────────────────────────────────────────────────────────

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
  search: z.string().default(""),
  status: z.string().default(""),
  mode: z.string().default(""),
  triggered_by: z.string().default(""),
});

// ── Status → badge mapping ───────────────────────────────────────────────────

const statusToBadge: Record<RunStatus, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
  cancelled: "stopped",
  pending: "pending",
};

const statusOptions = [
  { label: "Success", value: "success" },
  { label: "Failed", value: "failed" },
  { label: "Running", value: "running" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Pending", value: "pending" },
];

const modeOptions = [
  { label: "Run", value: "run" },
  { label: "Dry Run", value: "dry_run" },
];

const triggeredByOptions = [
  { label: "Manual", value: "manual" },
  { label: "Schedule", value: "schedule" },
  { label: "API", value: "api" },
  { label: "Pipeline", value: "pipeline" },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(ms: number | null): string {
  if (ms === null || ms === 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60000);
  const secs = Math.round((ms % 60000) / 1000);
  return `${mins}m ${secs}s`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// ── Execution Detail Modal (Pipeline Runner Layout) ──────────────────────────

type ModalTab = "logs" | "metrics" | "data-preview" | "variables";

interface LogEntry {
  timestamp: string;
  tag: string;
  message: string;
  node_name?: string;
  node_id?: string;
}

interface TaskItem {
  id: string;
  name: string;
  status: "pending" | "running" | "success" | "failed" | "skipped";
  duration?: string;
}

const taskStatusConfig: Record<string, { icon: string; color: string; label: string }> = {
  pending:    { icon: "schedule",     color: "text-on-surface-variant", label: "Pending" },
  running:    { icon: "sync",         color: "text-primary",            label: "Running" },
  success:    { icon: "check_circle", color: "text-tertiary",           label: "Success" },
  failed:     { icon: "error",        color: "text-error",              label: "Failed" },
  skipped:    { icon: "skip_next",    color: "text-on-surface-variant", label: "Skipped" },
  validated:  { icon: "check_circle", color: "text-tertiary",           label: "Validated" },
  validation_failed: { icon: "error", color: "text-error",              label: "Failed" },
};

const tagColors: Record<string, string> = {
  INFO: "text-accent",
  SUCC: "text-tertiary",
  WARN: "text-on-surface-variant",
  WARNING: "text-on-surface-variant",
  ERR: "text-error",
  ERROR: "text-error",
  DBT: "text-secondary",
};

function RunLogsModal({ run, pipelineName, projectName, onClose }: { run: PipelineRun; pipelineName: string; projectName: string; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<ModalTab>("logs");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logFilter, setLogFilter] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ columns: string[]; rows: Record<string, unknown>[]; totalCount?: number } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [apiMetrics, setApiMetrics] = useState<{ nodes: Array<{ node_id: string; node_name?: string; rows_produced?: number; duration_ms?: number; state?: string }>; aggregate?: { total_rows_produced?: number; total_bytes_scanned?: number; total_duration_ms?: number; node_count?: number; nodes_succeeded?: number; nodes_failed?: number } } | null>(null);

  // Derive tasks from node_results in metrics
  const tasks: TaskItem[] = useMemo(() => {
    if (!run.metrics) return [];
    const nodeResults = (run.metrics as Record<string, unknown>).node_results as Record<string, Record<string, unknown>> | undefined;
    if (!nodeResults) return [];
    return Object.entries(nodeResults).map(([nodeId, result]) => ({
      id: nodeId,
      name: (result.node_name as string) ?? nodeId.slice(0, 12),
      status: (result.status as TaskItem["status"]) ?? "pending",
      duration: result.duration_ms ? formatDuration(result.duration_ms as number) : undefined,
    }));
  }, [run.metrics]);

  // Extract metrics — prefer API response, fall back to run.metrics
  const metricsData = useMemo(() => {
    if (apiMetrics) {
      const agg = apiMetrics.aggregate;
      return {
        rowsExtracted: agg?.total_rows_produced ?? 0,
        rowsTransformed: 0,
        rowsLoaded: agg?.total_rows_produced ?? 0,
        stepDurations: apiMetrics.nodes.map((n) => ({
          step: n.node_name ?? n.node_id,
          durationMs: n.duration_ms ?? 0,
        })),
      };
    }
    if (!run.metrics) return null;
    const m = run.metrics as Record<string, unknown>;
    return {
      rowsExtracted: (m.rows_extracted ?? m.total_rows ?? 0) as number,
      rowsTransformed: (m.rows_transformed ?? 0) as number,
      rowsLoaded: (m.rows_loaded ?? 0) as number,
      stepDurations: (m.step_durations ?? []) as Array<{ step: string; durationMs: number }>,
    };
  }, [run.metrics, apiMetrics]);

  // Extract variable results from run.metrics
  const variableResults = useMemo(() => {
    if (!run.metrics) return null;
    const m = run.metrics as Record<string, unknown>;
    return (m.variable_results ?? null) as Record<string, unknown> | null;
  }, [run.metrics]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    if (!logFilter.trim()) return logs;
    const q = logFilter.toLowerCase();
    return logs.filter(
      (l) =>
        l.message.toLowerCase().includes(q) ||
        (l.node_name ?? "").toLowerCase().includes(q) ||
        l.tag.toLowerCase().includes(q)
    );
  }, [logs, logFilter]);

  // Fetch logs when modal opens
  useEffect(() => {
    const fetchLogs = async () => {
      setLogsLoading(true);
      try {
        const res = await apiClient.get<LogEntry[]>(
          `/pipelines/${run.runner_id}/runs/${run.id}/logs`,
        );
        if (res.success && Array.isArray(res.data)) {
          setLogs(res.data);
        }
      } catch {
        // Non-critical
      } finally {
        setLogsLoading(false);
      }
    };
    fetchLogs();
  }, [run.id, run.runner_id]);

  // Fetch execution metrics from dedicated endpoint
  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const res = await apiClient.get<{ nodes: Array<{ node_id: string; node_name?: string; rows_produced?: number; duration_ms?: number; state?: string }>; aggregate?: { total_rows_produced?: number; total_bytes_scanned?: number; total_duration_ms?: number; node_count?: number; nodes_succeeded?: number; nodes_failed?: number }; variable_results?: Record<string, unknown> }>(
          `/pipelines/${run.runner_id}/runs/${run.id}/metrics`,
        );
        if (res.success && res.data) {
          setApiMetrics(res.data);
        }
      } catch {
        // Fall back to run.metrics inline data
      }
    };
    fetchMetrics();
  }, [run.id, run.runner_id]);

  // Fetch data preview on tab switch
  useEffect(() => {
    if (activeTab !== "data-preview" || preview !== null) return;
    const fetchPreview = async () => {
      setPreviewLoading(true);
      try {
        const res = await apiClient.get<{
          columns: string[];
          rows: unknown[][];
          total_count: number;
        }>(`/pipelines/${run.runner_id}/runs/${run.id}/preview`);
        if (res.success && res.data) {
          const { columns, rows, total_count } = res.data;
          const objectRows = rows.map((row) => {
            const obj: Record<string, unknown> = {};
            columns.forEach((col, idx) => {
              obj[col] = (row as unknown[])[idx] ?? null;
            });
            return obj;
          });
          setPreview({ columns, rows: objectRows, totalCount: total_count });
        }
      } catch {
        setPreview({ columns: [], rows: [] });
      } finally {
        setPreviewLoading(false);
      }
    };
    fetchPreview();
  }, [activeTab, preview, run.id, run.runner_id]);

  // Status
  const isComplete = run.status === "success";
  const isFailed = run.status === "failed";
  const statusLabel = isComplete ? "Completed" : isFailed ? "Failed" : run.status === "running" ? "Running" : run.status;
  const statusDot = isComplete ? "bg-tertiary" : isFailed ? "bg-error" : "bg-on-surface-variant";

  return (
    <WorkspaceModal
      open
      onClose={onClose}
      title="Run Logs"
      icon="receipt_long"
      iconColor="text-primary"
      maxWidth="max-w-6xl"
      footer={<ModalCancelButton onClick={onClose} />}
    >
      {/* ── Header (Pipeline Runner style) ─────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline/30 shrink-0">
        <div className="flex items-center gap-3">
          <Icon
            name={isComplete ? "check_circle" : isFailed ? "error" : "schedule"}
            size={20}
            filled
            className={isComplete ? "text-tertiary" : isFailed ? "text-error" : "text-on-surface-variant"}
          />
          <div>
            <div className="flex items-center gap-2">
              {projectName && (
                <span className="font-medium text-xs text-on-surface-variant">{projectName}</span>
              )}
              {projectName && <span className="text-on-surface-variant/40">/</span>}
              <span className="font-headline text-sm font-semibold text-on-surface">{pipelineName}</span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
              <span className="font-medium text-xs text-on-surface-variant">{statusLabel}</span>
              <span className="text-on-surface-variant/40">·</span>
              <span className="font-mono text-[10px] text-on-surface-variant">{run.id.slice(0, 12)}</span>
              <span className="text-on-surface-variant/40">·</span>
              <span className="font-mono text-[10px] text-on-surface-variant">{formatDuration(run.duration_ms)}</span>
              {run.mode === "dry_run" && (
                <>
                  <span className="text-on-surface-variant/40">·</span>
                  <span className="font-medium text-[10px] px-2 py-0.5 rounded-md text-on-surface-variant bg-surface-container-low">Dry Run</span>
                </>
              )}
              {run.error && (
                <>
                  <span className="text-on-surface-variant/40">·</span>
                  <span className="font-medium text-xs text-error">{run.error}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <Icon name="schedule" size={13} />
          {formatDateTime(run.started_at)}
        </div>
      </div>

      {/* ── Progress bar ──────────────────────────────────────────── */}
      <div className="h-0.5 bg-outline/20 shrink-0 relative">
        <div
          className={`h-full ${isComplete ? "bg-tertiary" : isFailed ? "bg-error" : "bg-on-surface-variant"}`}
          style={{ width: "100%" }}
        />
      </div>

      {/* ── Body: Task sidebar + Tabs ─────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden" style={{ minHeight: 400 }}>
        {/* ── Left: Task Status sidebar ─────────────────────────── */}
        {tasks.length > 0 && (
          <div className="w-56 border-r border-outline/20 bg-surface-container-lowest flex flex-col shrink-0 overflow-y-auto">
            <div className="px-3 py-2 border-b border-outline/20">
              <span className="font-medium text-sm text-on-surface-variant">Task Status</span>
            </div>
            <div className="flex-1 py-1">
              {tasks.map((task) => {
                const cfg = taskStatusConfig[task.status] ?? taskStatusConfig.pending;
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
                        className={`${cfg.color} shrink-0`}
                      />
                      <div className="min-w-0">
                        <span className="font-headline text-sm text-on-surface block truncate">{task.name}</span>
                        <span className={`font-medium text-sm ${cfg.color}`}>{cfg.label}</span>
                      </div>
                    </div>
                    {task.duration && (
                      <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0 ml-2">{task.duration}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Right: Tabs panel ────────────────────────────────── */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Tab bar */}
          <div className="flex items-center justify-between px-4 py-1.5 border-b border-outline/20 shrink-0">
            <div className="flex items-center gap-1">
              {(["logs", "metrics", "data-preview", "variables"] as ModalTab[]).map((tab) => {
                const tabLabel = tab === "logs" ? "Live Logs" : tab === "metrics" ? "Metrics" : tab === "data-preview" ? "Data Preview" : "Variables";
                const tabIcon = tab === "logs" ? "terminal" : tab === "metrics" ? "monitoring" : tab === "data-preview" ? "table_view" : "data_object";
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
                <div className="relative">
                  <Icon name="filter_list" size={14} className="absolute left-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  <input
                    value={logFilter}
                    onChange={(e) => setLogFilter(e.target.value)}
                    placeholder="Filter logs..."
                    aria-label="Filter log lines"
                    className="pl-6 pr-2 py-0.5 w-36 bg-surface border border-outline/30 rounded text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const text = logs.map((l) => `${l.timestamp} [${l.tag}]${l.node_name ? ` ${l.node_name}` : ""} ${l.message}`).join("\n");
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
            {/* ── Logs ─────────────────────────────────────────── */}
            {activeTab === "logs" && (
              <div className="font-mono text-xs leading-relaxed">
                {logsLoading && (
                  <div className="px-4 py-6 text-center text-on-surface-variant">
                    <Icon name="hourglass_empty" size={16} className="animate-spin inline-block mr-2" />
                    Loading logs...
                  </div>
                )}
                {!logsLoading && filteredLogs.length === 0 && (
                  <div className="px-4 py-6 text-center text-on-surface-variant">
                    <Icon name="info" size={16} className="inline-block mr-2" />
                    {logs.length === 0 ? "No logs available for this run." : "No logs match your filter."}
                  </div>
                )}
                {!logsLoading && filteredLogs.map((line, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 px-4 py-0.5 hover:bg-surface-container-low/50 transition-colors ${
                      line.tag === "DBT" ? "border-l-2 border-purple-500 bg-surface/30" : ""
                    }`}
                  >
                    <span className="text-on-surface-variant shrink-0 select-none w-24">{line.timestamp}</span>
                    <span className={`shrink-0 w-12 font-bold ${tagColors[line.tag] ?? "text-on-surface-variant"}`}>
                      [{line.tag}]
                    </span>
                    <span className="shrink-0 w-36 truncate text-cyan-600 dark:text-cyan-400 font-medium">
                      {line.node_name ?? ""}
                    </span>
                    <span className="text-on-surface">{line.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* ── Metrics ──────────────────────────────────────── */}
            {activeTab === "metrics" && (
              <div className="p-4 space-y-4">
                {metricsData ? (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="border border-outline/20 rounded-lg p-3">
                        <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Extracted</span>
                        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{metricsData.rowsExtracted.toLocaleString()}</span>
                      </div>
                      <div className="border border-outline/20 rounded-lg p-3">
                        <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Transformed</span>
                        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{metricsData.rowsTransformed.toLocaleString()}</span>
                      </div>
                      <div className="border border-outline/20 rounded-lg p-3">
                        <span className="font-medium text-sm text-on-surface-variant block mb-1">Rows Loaded</span>
                        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{metricsData.rowsLoaded.toLocaleString()}</span>
                      </div>
                    </div>

                    {metricsData.stepDurations.length > 0 && (
                      <div>
                        <span className="font-medium text-sm text-on-surface-variant block mb-2">Per-Step Duration Breakdown</span>
                        <div className="border border-outline/20 rounded-lg overflow-hidden">
                          <div className="grid grid-cols-[1fr_120px_120px] gap-2 px-3 py-2 bg-surface-container-low border-b border-outline/20">
                            <span className="font-medium text-sm text-on-surface-variant">Step</span>
                            <span className="font-medium text-sm text-on-surface-variant text-right">Duration</span>
                            <span className="font-medium text-sm text-on-surface-variant text-right">% of Total</span>
                          </div>
                          {metricsData.stepDurations.map((step, idx) => {
                            const totalMs = metricsData.stepDurations.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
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
                    )}

                    <div className="flex items-center justify-between px-3 py-2 border border-outline/20 bg-surface-container-lowest">
                      <span className="font-medium text-sm text-on-surface-variant">Total Elapsed</span>
                      <span className="font-mono text-sm text-on-surface">{formatDuration(run.duration_ms)}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center h-32 text-on-surface-variant">
                    <div className="text-center">
                      <Icon name="monitoring" size={32} className="mx-auto mb-2 text-on-surface-variant/50" />
                      <span className="font-medium text-sm">No metrics available for this run.</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Data Preview ──────────────────────────────────── */}
            {activeTab === "data-preview" && (
              <div className="p-4">
                {previewLoading && (
                  <div className="flex items-center justify-center h-32 text-on-surface-variant">
                    <Icon name="hourglass_empty" size={16} className="animate-spin mr-2" />
                    Loading data preview...
                  </div>
                )}
                {!previewLoading && preview && preview.columns.length === 0 && (
                  <div className="flex items-center justify-center h-32 text-on-surface-variant">
                    <div className="text-center">
                      <Icon name="table_view" size={32} className="mx-auto mb-2 text-on-surface-variant/50" />
                      <span className="font-medium text-sm">No data preview available.</span>
                    </div>
                  </div>
                )}
                {!previewLoading && preview && preview.columns.length > 0 && (
                  <div className="border border-outline/20 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-surface-container-low border-b border-outline/20">
                            <th className="px-3 py-2 text-left font-medium text-sm text-on-surface-variant w-10">#</th>
                            {preview.columns.map((col) => (
                              <th key={col} className="px-3 py-2 text-left font-medium text-sm text-on-surface-variant">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {preview.rows.map((row, idx) => (
                            <tr key={idx} className="border-b border-outline/20 last:border-b-0 hover:bg-surface-container-low/50">
                              <td className="px-3 py-1.5 font-mono text-xs text-on-surface-variant">{idx + 1}</td>
                              {preview.columns.map((col) => (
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
                    <div className="px-3 py-2 bg-surface border-t border-outline/20 flex items-center justify-between">
                      <span className="font-medium text-sm text-on-surface-variant">
                        Showing 1–{preview.rows.length} of {preview.totalCount ?? preview.rows.length} rows · {preview.columns.length} columns
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Variables ──────────────────────────────────────── */}
            {activeTab === "variables" && (
              <div className="p-4 space-y-4 overflow-y-auto">
                {variableResults && Object.keys(variableResults).length > 0 ? (
                  Object.entries(variableResults).map(([varName, varValue]) => (
                    <div key={varName} className="border border-outline/20 rounded-lg overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-surface-container-low border-b border-outline/20">
                        <div className="flex items-center gap-2">
                          <Icon name={Array.isArray(varValue) ? "table_chart" : "data_object"} size={14} className="text-primary" />
                          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface font-semibold">{varName}</span>
                        </div>
                        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                          {Array.isArray(varValue) ? `grid · ${varValue.length} rows` : "scalar"}
                        </span>
                      </div>
                      <div className="px-3 py-2">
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
                                {(varValue as Record<string, unknown>[]).slice(0, 50).map((row, idx) => (
                                  <tr key={idx} className="border-b border-outline/20 last:border-b-0 hover:bg-surface-container-low/40">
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
                          <span className="text-on-surface-variant text-xs">No rows captured</span>
                        ) : typeof varValue === "object" && varValue !== null && "error" in (varValue as Record<string, unknown>) ? (
                          <span className="text-error text-xs">{String((varValue as Record<string, unknown>).error)}</span>
                        ) : typeof varValue === "object" && varValue !== null && "value" in (varValue as Record<string, unknown>) ? (
                          <span className="font-mono text-sm text-on-surface">{String((varValue as Record<string, unknown>).value)}</span>
                        ) : (
                          <span className="font-mono text-sm text-on-surface">{String(varValue)}</span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 gap-2 text-on-surface-variant">
                    <Icon name="data_object" size={24} className="opacity-40" />
                    <span className="font-label text-[length:var(--text-label-sm)]">No variable results for this run.</span>
                    <span className="font-label text-[10px] text-on-surface-variant/60">Variables are captured from post-processing configured on nodes.</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceModal>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function RunHistoryPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [logsRun, setLogsRun] = useState<PipelineRun | null>(null);
  const [view, setView] = useState<ViewMode>("table");

  const { runs, meta, loading, error, fetchRuns, pipelines } =
    usePipelineRunsStore();

  // Build pipeline name lookup
  const pipelineNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pipelines) map.set(p.id, p.name);
    return map;
  }, [pipelines]);

  // Build pipeline project name lookup (pipeline_id → project_name)
  const [projectNameMap, setProjectNameMap] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    // Fetch pipeline details to get project associations
    const fetchProjectNames = async () => {
      const uniqueRunnerIds = [...new Set(runs.map((r) => r.runner_id).filter(Boolean))];
      if (uniqueRunnerIds.length === 0) return;

      const results = await Promise.allSettled(
        uniqueRunnerIds.map((id) =>
          apiClient.get<{ id: string; pipeline_project_id?: string }>(`/pipelines/${id}`),
        ),
      );

      // Collect unique project IDs
      const pipelineToProject = new Map<string, string>();
      const projectIds = new Set<string>();
      results.forEach((r, idx) => {
        if (r.status === "fulfilled" && r.value.data?.pipeline_project_id) {
          pipelineToProject.set(uniqueRunnerIds[idx], r.value.data.pipeline_project_id);
          projectIds.add(r.value.data.pipeline_project_id);
        }
      });

      if (projectIds.size === 0) return;

      // Fetch project names
      const projectResults = await Promise.allSettled(
        [...projectIds].map((id) =>
          apiClient.get<{ id: string; name: string }>(`/pipeline-projects/${id}`),
        ),
      );

      const projectIdToName = new Map<string, string>();
      projectResults.forEach((r) => {
        if (r.status === "fulfilled" && r.value.data?.id && r.value.data?.name) {
          projectIdToName.set(r.value.data.id, r.value.data.name);
        }
      });

      // Map pipeline_id → project_name
      const newMap = new Map<string, string>();
      for (const [pipelineId, projectId] of pipelineToProject) {
        const name = projectIdToName.get(projectId);
        if (name) newMap.set(pipelineId, name);
      }
      setProjectNameMap(newMap);
    };

    if (runs.length > 0) fetchProjectNames();
  }, [runs]);

  useEffect(() => {
    fetchRuns({
      page: urlState.page,
      pageSize: urlState.pageSize,
      status: urlState.status || undefined,
      mode: urlState.mode || undefined,
      triggered_by: urlState.triggered_by || undefined,
    });
  }, [urlState.page, urlState.pageSize, urlState.status, urlState.mode, urlState.triggered_by, fetchRuns]);

  // Client-side search filter on pipeline name
  const filtered = useMemo(() => {
    if (!urlState.search.trim()) return runs;
    const q = urlState.search.toLowerCase();
    return runs.filter((r) => {
      const name = pipelineNameMap.get(r.runner_id) ?? r.runner_id ?? "";
      return name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q);
    });
  }, [runs, urlState.search, pipelineNameMap]);

  const handleSearchChange = useCallback(
    (search: string) => setUrlState({ search, page: 1 }),
    [setUrlState],
  );
  const handleStatusChange = useCallback(
    (status: string) => setUrlState({ status, page: 1 }),
    [setUrlState],
  );
  const handleModeChange = useCallback(
    (mode: string) => setUrlState({ mode, page: 1 }),
    [setUrlState],
  );
  const handleTriggeredByChange = useCallback(
    (triggered_by: string) => setUrlState({ triggered_by, page: 1 }),
    [setUrlState],
  );
  const handlePageChange = useCallback(
    (page: number) => setUrlState({ page }),
    [setUrlState],
  );
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  const openLogs = (run: PipelineRun) => setLogsRun(run);
  const closeLogs = () => setLogsRun(null);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Page header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-outline-variant shrink-0">
        <div>
          <h1 className="font-headline text-[length:var(--text-headline-sm)] text-on-surface">
            Run History
          </h1>
          <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-0.5">
            Pipeline execution history
          </p>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Filters */}
      <div className="px-6 py-3 border-b border-outline-variant shrink-0 flex flex-wrap items-center gap-3">
        <SearchFilterBar
          searchValue={urlState.search}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search by pipeline name or run ID..."
        />
        <SelectFilter
          label="Status"
          value={urlState.status}
          options={statusOptions}
          onChange={handleStatusChange}
        />
        <SelectFilter
          label="Mode"
          value={urlState.mode}
          options={modeOptions}
          onChange={handleModeChange}
        />
        <SelectFilter
          label="Triggered by"
          value={urlState.triggered_by}
          options={triggeredByOptions}
          onChange={handleTriggeredByChange}
        />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {/* Error */}
        {error && (
          <div className="m-6 flex items-center gap-3 px-4 py-3 border border-error/30 bg-error/5 text-error">
            <Icon name="error" size={18} />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !error && (
          <div className="divide-y divide-outline-variant/50">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="px-6 py-4 flex items-center gap-4 animate-pulse">
                <div className="h-4 w-40 bg-surface-container-high rounded-sm" />
                <div className="h-4 w-24 bg-surface-container-high rounded-sm" />
                <div className="h-4 w-20 bg-surface-container-high rounded-sm ml-auto" />
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <div className="w-14 h-14 bg-surface-container-high flex items-center justify-center">
              <Icon name="history" size={28} className="text-on-surface-variant" />
            </div>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              No runs found
            </p>
            <p className="text-sm text-on-surface-variant max-w-xs">
              {urlState.search || urlState.status || urlState.mode
                ? "Try adjusting your filters."
                : "Pipeline runs will appear here after you execute a pipeline."}
            </p>
          </div>
        )}

        {/* Grid view */}
        {!loading && filtered.length > 0 && view === "grid" && (
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((run) => {
              const pipelineName =
                run.pipeline_name ??
                pipelineNameMap.get(run.runner_id) ??
                run.runner_id?.slice(0, 8) ?? "—";
              const badgeStatus = statusToBadge[run.status] ?? "pending";
              const runProjectName = projectNameMap.get(run.runner_id) ?? "";

              return (
                <div
                  key={run.id}
                  className="bg-surface-container-lowest border border-outline-variant shadow-brutalist flex flex-col"
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between px-4 pt-4 pb-2 gap-2">
                    <div className="min-w-0">
                      <p className="font-headline text-[length:var(--text-label-md)] text-on-surface truncate font-semibold">
                        {pipelineName}
                      </p>
                      {runProjectName && (
                        <p className="flex items-center gap-1 text-xs text-on-surface-variant mt-0.5">
                          <Icon name="folder" size={11} />
                          {runProjectName}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={badgeStatus} label={run.status} />
                  </div>

                  {/* Card body */}
                  <div className="px-4 pb-3 flex flex-col gap-2 flex-1">
                    <span className={`self-start inline-flex items-center gap-1 px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-surface-container-high ${run.mode === "dry_run" ? "text-on-surface-variant" : "text-primary"}`}>
                      <Icon name={run.mode === "dry_run" ? "science" : "play_arrow"} size={12} />
                      {run.mode === "dry_run" ? "Dry Run" : "Run"}
                    </span>
                    <div className="flex items-center gap-1.5 text-sm text-on-surface-variant">
                      <Icon name={run.triggered_by === "schedule" ? "schedule" : run.triggered_by === "api" ? "code" : run.triggered_by === "pipeline" ? "account_tree" : "person"} size={13} />
                      <span className="capitalize">{run.triggered_by ?? "manual"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm text-on-surface-variant">
                      <Icon name="schedule" size={13} />
                      <span>{formatDateTime(run.started_at)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm text-on-surface font-mono">
                      <Icon name="timer" size={13} className="text-on-surface-variant" />
                      <span>{formatDuration(run.duration_ms)}</span>
                    </div>
                  </div>

                  {/* Card footer */}
                  <button
                    type="button"
                    onClick={() => openLogs(run)}
                    className="flex items-center justify-center gap-1.5 px-4 py-2 border-t border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors"
                  >
                    <Icon name="receipt_long" size={14} />
                    View Logs
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Table view */}
        {!loading && filtered.length > 0 && view === "table" && (
          <div>
            {/* Table header */}
            <div className="grid grid-cols-[2fr_1.5fr_1fr_1fr_1fr_1fr_1fr_40px] gap-4 px-6 py-2.5 bg-surface-container-high border-b border-outline-variant sticky top-0 z-10">
              {["Pipeline", "Project", "Status", "Mode", "Triggered By", "Started At", "Duration"].map((h) => (
                <span key={h} className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {h}
                </span>
              ))}
              <span />
            </div>

            {filtered.map((run) => {
              const pipelineName =
                run.pipeline_name ??
                pipelineNameMap.get(run.runner_id) ??
                run.runner_id?.slice(0, 8) ?? "—";
              const badgeStatus = statusToBadge[run.status] ?? "pending";
              const runProjectName = projectNameMap.get(run.runner_id) ?? "—";

              return (
                <div key={run.id} className="border-b border-outline-variant/50 hover:bg-surface-container-low/60 transition-colors">
                  <div className="grid grid-cols-[2fr_1.5fr_1fr_1fr_1fr_1fr_1fr_40px] gap-4 px-6 py-3.5 items-center">
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-medium text-on-surface truncate">{pipelineName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon name="folder" size={13} className="text-on-surface-variant shrink-0" />
                      <span className="text-sm text-on-surface-variant truncate">{runProjectName}</span>
                    </div>
                    <div><StatusBadge status={badgeStatus} label={run.status} /></div>
                    <div>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-surface-container-high ${run.mode === "dry_run" ? "text-on-surface-variant" : "text-primary"}`}>
                        <Icon name={run.mode === "dry_run" ? "science" : "play_arrow"} size={13} />
                        {run.mode === "dry_run" ? "Dry Run" : "Run"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Icon name={run.triggered_by === "schedule" ? "schedule" : run.triggered_by === "api" ? "code" : run.triggered_by === "pipeline" ? "account_tree" : "person"} size={14} className="text-on-surface-variant" />
                      <span className="text-sm text-on-surface capitalize">{run.triggered_by ?? "manual"}</span>
                    </div>
                    <span className="text-sm text-on-surface-variant">{formatDateTime(run.started_at)}</span>
                    <span className="text-sm text-on-surface font-mono">{formatDuration(run.duration_ms)}</span>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => openLogs(run)}
                        className="p-1 text-on-surface-variant hover:text-primary transition-colors"
                        aria-label="View logs"
                        title="View Logs"
                      >
                        <Icon name="receipt_long" size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {meta && meta.total > 0 && (
        <div className="shrink-0 border-t border-outline-variant px-6 py-3">
          <Pagination
            page={meta.page}
            pageSize={meta.pageSize}
            totalCount={meta.total}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      )}

      {/* Logs Modal */}
      {logsRun && <RunLogsModal run={logsRun} pipelineName={logsRun.pipeline_name ?? pipelineNameMap.get(logsRun.runner_id) ?? logsRun.runner_id?.slice(0, 8) ?? "—"} projectName={projectNameMap.get(logsRun.runner_id) ?? ""} onClose={closeLogs} />}
    </div>
  );
}
