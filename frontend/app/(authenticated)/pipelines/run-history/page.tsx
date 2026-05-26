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

// ── Logs Modal ───────────────────────────────────────────────────────────────

type ModalTab = "logs" | "preview";

interface LogEntry {
  timestamp: string;
  tag: string;
  message: string;
  node_name?: string;
}

function RunLogsModal({ run, pipelineName, projectName, onClose }: { run: PipelineRun; pipelineName: string; projectName: string; onClose: () => void }) {
  const badgeStatus = statusToBadge[run.status] ?? "pending";
  const [activeTab, setActiveTab] = useState<ModalTab>("logs");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [preview, setPreview] = useState<{ columns: string[]; rows: Record<string, unknown>[] } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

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

  // Fetch data preview when tab switches
  useEffect(() => {
    if (activeTab !== "preview" || preview !== null) return;
    const fetchPreview = async () => {
      setPreviewLoading(true);
      try {
        const res = await apiClient.get<{
          columns: string[];
          rows: unknown[][];
          total_count: number;
        }>(`/pipelines/${run.runner_id}/runs/${run.id}/preview`);
        if (res.success && res.data) {
          const { columns, rows } = res.data;
          const objectRows = rows.map((row) => {
            const obj: Record<string, unknown> = {};
            columns.forEach((col, idx) => {
              obj[col] = (row as unknown[])[idx] ?? null;
            });
            return obj;
          });
          setPreview({ columns, rows: objectRows });
        }
      } catch {
        setPreview({ columns: [], rows: [] });
      } finally {
        setPreviewLoading(false);
      }
    };
    fetchPreview();
  }, [activeTab, preview, run.id, run.runner_id]);

  return (
    <WorkspaceModal
      open
      onClose={onClose}
      title={`Execution Logs — ${pipelineName}`}
      icon="receipt_long"
      iconColor="text-primary"
      maxWidth="max-w-4xl"
      footer={<ModalCancelButton onClick={onClose} />}
    >
      {/* Run meta bar */}
      <div className="flex flex-wrap items-center gap-4 px-4 py-3 bg-surface-container-low border-b border-outline-variant">
        <StatusBadge status={badgeStatus} label={run.status} />
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-surface-container-high ${run.mode === "dry_run" ? "text-on-surface-variant" : "text-primary"}`}>
          <Icon name={run.mode === "dry_run" ? "science" : "play_arrow"} size={13} />
          {run.mode === "dry_run" ? "Dry Run" : "Run"}
        </span>
        {projectName && (
          <span className="flex items-center gap-1.5 text-sm text-on-surface-variant">
            <Icon name="folder" size={13} />
            {projectName}
          </span>
        )}
        <span className="flex items-center gap-1.5 text-sm text-on-surface-variant">
          <Icon name="schedule" size={13} />
          {formatDateTime(run.started_at)}
        </span>
        <span className="flex items-center gap-1.5 text-sm text-on-surface font-mono">
          <Icon name="timer" size={13} className="text-on-surface-variant" />
          {formatDuration(run.duration_ms)}
        </span>
        {run.error && (
          <span className="ml-auto flex items-center gap-1 text-sm text-error">
            <Icon name="error" size={14} />
            {run.error}
          </span>
        )}
      </div>

      {/* Metrics */}
      {run.metrics && Object.keys(run.metrics).length > 0 && (
        <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex flex-wrap gap-6">
          {Object.entries(run.metrics).map(([key, val]) => (
            <div key={key} className="flex flex-col">
              <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                {key.replace(/_/g, " ")}
              </span>
              <span className="font-headline text-[length:var(--text-label-md)] text-on-surface">
                {String(val)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Tabs: Logs | Data Preview */}
      <div className="flex items-center gap-0 border-b border-outline-variant bg-surface-container-low px-4">
        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors border-b-2 ${
            activeTab === "logs"
              ? "border-primary text-primary"
              : "border-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Icon name="terminal" size={13} />
            Logs
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("preview")}
          className={`px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors border-b-2 ${
            activeTab === "preview"
              ? "border-primary text-primary"
              : "border-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Icon name="table_chart" size={13} />
            Data Preview
          </span>
        </button>
      </div>

      {/* Tab content */}
      <div className="max-h-[400px] overflow-auto">
        {activeTab === "logs" && (
          <div className="font-mono text-xs">
            {logsLoading && (
              <div className="px-4 py-6 text-center text-on-surface-variant">
                <Icon name="hourglass_empty" size={16} className="animate-spin inline-block mr-2" />
                Loading logs...
              </div>
            )}
            {!logsLoading && logs.length === 0 && (
              <div className="px-4 py-6 text-center text-on-surface-variant">
                <Icon name="info" size={16} className="inline-block mr-2" />
                No logs available for this run.
              </div>
            )}
            {!logsLoading && logs.length > 0 && (
              <div className="divide-y divide-outline-variant/30">
                {logs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-3 px-4 py-1.5 hover:bg-surface-container-low/50">
                    <span className="text-on-surface-variant/60 shrink-0 w-[140px]">
                      {new Date(log.timestamp).toLocaleTimeString(undefined, { hour12: false, fractionalSecondDigits: 3 })}
                    </span>
                    <span className={`shrink-0 w-[60px] uppercase font-semibold ${
                      log.tag === "ERROR" ? "text-error" :
                      log.tag === "WARN" || log.tag === "WARNING" ? "text-warning" :
                      "text-on-surface-variant"
                    }`}>
                      {log.tag}
                    </span>
                    {log.node_name && (
                      <span className="shrink-0 px-1.5 py-0.5 bg-primary/10 text-primary rounded text-[10px]">
                        {log.node_name}
                      </span>
                    )}
                    <span className="text-on-surface break-all">{log.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "preview" && (
          <div>
            {previewLoading && (
              <div className="px-4 py-6 text-center text-on-surface-variant">
                <Icon name="hourglass_empty" size={16} className="animate-spin inline-block mr-2" />
                Loading data preview...
              </div>
            )}
            {!previewLoading && preview && preview.columns.length === 0 && (
              <div className="px-4 py-6 text-center text-on-surface-variant">
                <Icon name="info" size={16} className="inline-block mr-2" />
                No data preview available for this run.
              </div>
            )}
            {!previewLoading && preview && preview.columns.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-surface-container-high border-b border-outline-variant sticky top-0">
                      {preview.columns.map((col) => (
                        <th key={col} className="px-3 py-2 text-left font-label text-[10px] uppercase tracking-widest text-on-surface-variant whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {preview.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-surface-container-low/50">
                        {preview.columns.map((col) => (
                          <td key={col} className="px-3 py-1.5 text-on-surface whitespace-nowrap max-w-[200px] truncate">
                            {row[col] === null ? <span className="text-on-surface-variant/50 italic">null</span> : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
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
