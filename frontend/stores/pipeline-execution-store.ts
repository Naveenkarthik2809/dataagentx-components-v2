/**
 * Pipeline Execution Store — Manages pipeline execution, cancellation,
 * retry, single-node execution, and real-time log streaming via SSE.
 *
 * Data flow:
 *   UI → this store → apiClient / SSE → state update → UI re-render
 *
 * API Prefix: /pipelines/{id}/execute, /pipelines/{id}/runs
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type {
  PipelineExecution,
  LogLine,
  ExecutionMetrics,
  NodeRunResult,
} from "@/lib/pipeline-workspace/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface ExecutePipelineOptions {
  dry_run?: boolean;
}

export interface ExecuteNodeOptions {
  /** Optional parameters to pass to the node execution */
  params?: Record<string, unknown>;
}

interface ExecuteResponse {
  run_id: string;
  status: string;
}

interface NodeExecuteResponse {
  run_id: string;
  workflow_id: string;
  status: string;
  pipeline_id: string;
  node_id: string;
  mode: string;
}

// ── State & Actions ─────────────────────────────────────────────────────────

interface PipelineExecutionState {
  currentExecution: PipelineExecution | null;
  logs: LogLine[];
  executionMetrics: ExecutionMetrics | null;
  dataPreview: { columns: string[]; rows: Record<string, unknown>[]; totalCount: number; offset: number; limit: number; hasMore: boolean } | null;
  nodeRunResult: NodeRunResult | null;
  /** Whether a single-node run is actively streaming (not a full pipeline run). */
  nodeRunActive: boolean;
  /** Per-node execution status for canvas visualization */
  nodeExecutionStatus: Record<string, "pending" | "running" | "completed" | "failed">;
  loading: boolean;
  error: string | null;
}

interface PipelineExecutionActions {
  /** Execute a full pipeline (run or dry-run). Starts SSE log streaming. */
  executePipeline: (id: string, options?: ExecutePipelineOptions) => Promise<void>;
  /** Attach to an already-started run (e.g. dry-run started via separate endpoint). */
  attachToRun: (pipelineId: string, runId: string, mode: "run" | "dry-run") => void;
  /** Cancel a running pipeline execution. */
  cancelRun: (id: string, runId: string) => Promise<void>;
  /** Pause a running pipeline execution. */
  pauseRun: (id: string, runId: string) => Promise<void>;
  /** Resume a paused pipeline execution. */
  resumeRun: (id: string, runId: string) => Promise<void>;
  /** Retry a failed pipeline execution. When fromFailed=true, skips already-completed nodes. */
  retryRun: (id: string, runId: string, options?: { fromFailed?: boolean }) => Promise<void>;
  /** Execute a single node in isolation. */
  executeNode: (pipelineId: string, nodeId: string, options?: ExecuteNodeOptions) => Promise<void>;
  /** Fetch execution metrics for a completed run. */
  fetchMetrics: (pipelineId: string, runId: string) => Promise<void>;
  /** Fetch data preview for a completed run. */
  fetchPreview: (pipelineId: string, runId: string) => Promise<void>;
  /** Fetch a specific page of data preview. */
  fetchPreviewPage: (pipelineId: string, runId: string, offset: number, limit: number) => Promise<void>;
  /** Clear execution state (logs, metrics, results). */
  reset: () => void;
  /** Clear only node run result. */
  clearNodeRunResult: () => void;
}

type PipelineExecutionStore = PipelineExecutionState & PipelineExecutionActions;

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineExecutionState = {
  currentExecution: null,
  logs: [],
  executionMetrics: null,
  dataPreview: null,
  nodeRunResult: null,
  nodeRunActive: false,
  nodeExecutionStatus: {},
  loading: false,
  error: null,
};

// ── Optimistic Project Status Helper ────────────────────────────────────────

/**
 * Optimistically patches the pipeline project's execution_status in the local
 * pipeline-projects-store. This ensures the dashboard/cards update immediately
 * without waiting for a re-fetch from the API.
 */
function patchProjectExecutionStatus(
  pipelineId: string,
  status: "running" | "idle" | "completed" | "failed" | "cancelled" | "paused",
  meta?: { run_id?: string; mode?: string; pipeline_name?: string },
): void {
  try {
    const { usePipelineProjectsStore } = require("@/stores/pipeline-projects-store");
    const { usePipelinesStore } = require("@/stores/pipelines-store");

    // Find the pipeline to get its project ID
    const pipeline = usePipelinesStore.getState().data.find(
      (p: { id: string }) => p.id === pipelineId,
    );
    const projectId = pipeline?.pipelineProjectId;
    if (!projectId) return;

    const projectsStore = usePipelineProjectsStore.getState();
    const executionStatus = status === "running"
      ? {
          status: "running" as const,
          run_id: meta?.run_id ?? "",
          pipeline_id: pipelineId,
          pipeline_name: meta?.pipeline_name ?? pipeline?.name ?? "",
          mode: meta?.mode ?? "run",
          started_at: new Date().toISOString(),
          triggered_by: "manual" as const,
          run_log_id: meta?.run_id ?? "",
          sse_stream_id: `${pipelineId}/${meta?.run_id ?? ""}`,
        }
      : { status: status as string };

    usePipelineProjectsStore.setState({
      data: projectsStore.data.map((p: { id: string }) =>
        p.id === projectId ? { ...p, execution_status: executionStatus } : p,
      ),
    });
  } catch {
    // pipeline-projects-store or pipelines-store not available — skip silently
  }
}

// ── SSE Helper ──────────────────────────────────────────────────────────────

/** Active AbortController for cleanup on cancel/reset. */
let activeStreamController: AbortController | null = null;

/** Reconnection state for log stream */
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;

/** Last received SSE event ID — used for cursor-based reconnect */
let lastEventId = "0";

/**
 * Starts a streaming connection to receive execution logs.
 * Uses fetch with the same auth headers as apiClient (Authorization + X-Workspace-Id).
 * Appends each log line to the store as it arrives.
 *
 * The backend sends each SSE event with an `id:` field (Redis stream cursor).
 * On reconnect, we pass this as `Last-Event-ID` header so the server resumes
 * from the last received entry (no duplicates, no gaps).
 */
function startLogStream(
  pipelineId: string,
  runId: string,
  set: (partial: Partial<PipelineExecutionState> | ((state: PipelineExecutionState) => Partial<PipelineExecutionState>)) => void,
): void {
  // Close any existing stream
  if (activeStreamController) {
    activeStreamController.abort();
    activeStreamController = null;
  }
  // Reset reconnect counter on fresh stream start (but preserve lastEventId for reconnect)
  if (reconnectAttempts === 0) {
    lastEventId = "0";
  }

  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
  const url = `${baseUrl}/api/v1/pipelines/${pipelineId}/runs/${runId}/logs/stream`;

  // Read token from cookie (same as apiClient)
  let token = "";
  if (typeof window !== "undefined") {
    const match = document.cookie.split("; ").find((c) => c.startsWith("access_token="));
    token = match ? decodeURIComponent(match.split("=")[1]) : "";
  }

  // Read workspace ID (same as apiClient)
  let workspaceId = "";
  if (typeof window !== "undefined") {
    try {
      const { useWorkspaceSetupStore } = require("@/stores/workspace-store");
      const state = useWorkspaceSetupStore.getState();
      workspaceId = state.activeWorkspaceId || (state.workspaces.length > 0 ? state.workspaces[0].id : "");
    } catch { /* */ }
  }

  const controller = new AbortController();
  activeStreamController = controller;

  fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${token}`,
      "X-Workspace-Id": workspaceId,
      "Accept": "text/event-stream",
      ...(lastEventId !== "0" ? { "Last-Event-ID": lastEventId } : {}),
    },
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const text = await response.text();
        set({ error: `Log stream failed: ${text}` });
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        // Track the id field from SSE events for reconnect support
        let currentEventId = "";

        for (const line of lines) {
          // Capture SSE event ID for Last-Event-ID reconnect
          if (line.startsWith("id: ") || line.startsWith("id:")) {
            currentEventId = line.slice(line.indexOf(":") + 1).trim();
            if (currentEventId) {
              lastEventId = currentEventId;
            }
            continue;
          }

          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (!data) continue;

          try {
            const parsed = JSON.parse(data);

            // Check for completion event (includes dry_run_completed)
            if (parsed._event === "complete" || parsed.status === "dry_run_completed") {
              // Determine the final phase based on the run's actual status
              const dbStatus: string = parsed.status || "";
              let finalPhase: "completed" | "failed" = "completed";
              if (dbStatus === "failed" || dbStatus === "cancelled" || dbStatus === "partial_failure") {
                finalPhase = "failed";
              }

              // Determine if this is a node-run by checking nodeRunActive flag
              let isNodeRun = false;
              set((state) => {
                isNodeRun = state.nodeRunActive;
                return {
                  currentExecution: state.currentExecution
                    ? {
                        ...state.currentExecution,
                        phase: finalPhase,
                        completedAt: new Date().toISOString(),
                        ...(parsed.status === "dry_run_completed" ? { isDryRun: true } : {}),
                        ...(dbStatus === "cancelled" ? { error: "Cancelled by user" } : {}),
                      }
                    : null,
                  ...(isNodeRun ? { nodeRunActive: false } : {}),
                };
              });

              // For node-run: fetch preview data and populate nodeRunResult
              if (isNodeRun) {
                try {
                  const previewRes = await apiClient.get<{
                    columns: string[];
                    rows: Record<string, unknown>[];
                    row_count?: number;
                  }>(`/pipelines/${pipelineId}/runs/${runId}/preview`);

                  if (previewRes.success && previewRes.data) {
                    const { columns, rows, row_count } = previewRes.data;
                    set((state) => {
                      // Calculate duration from logs
                      const logs = state.logs;
                      const firstTs = logs.length > 0 ? new Date(logs[0].timestamp).getTime() : 0;
                      const lastTs = logs.length > 0 ? new Date(logs[logs.length - 1].timestamp).getTime() : 0;
                      const durationMs = lastTs - firstTs;

                      return {
                        nodeRunResult: {
                          columns: columns ?? [],
                          rows: rows ?? [],
                          rowCount: row_count ?? rows?.length ?? 0,
                          executionTimeMs: durationMs > 0 ? durationMs : 0,
                        },
                      };
                    });
                  } else {
                    set({
                      nodeRunResult: {
                        columns: [],
                        rows: [],
                        rowCount: 0,
                        executionTimeMs: 0,
                      },
                    });
                  }
                } catch {
                  // Preview fetch failed — show success without data
                  set({
                    nodeRunResult: {
                      columns: [],
                      rows: [],
                      rowCount: 0,
                      executionTimeMs: 0,
                    },
                  });
                }
              }

              // Optimistically update project execution status
              patchProjectExecutionStatus(pipelineId, finalPhase === "failed" ? "failed" : "completed");
              reader.cancel();
              activeStreamController = null;
              return;
            }

            // Check for error event
            if (parsed._event === "error") {
              let isNodeRun = false;
              set((state) => {
                isNodeRun = state.nodeRunActive;
                return { nodeRunActive: false };
              });

              if (isNodeRun) {
                set({
                  nodeRunResult: {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    executionTimeMs: 0,
                    error: parsed.message ?? "Node execution failed",
                  },
                });
              } else {
                set({
                  error: parsed.message ?? "Execution failed",
                  currentExecution: {
                    id: runId,
                    phase: "failed",
                    mode: "run",
                    tasks: [],
                    startedAt: new Date().toISOString(),
                    error: parsed.message,
                  },
                });
              }
              // Optimistically update project execution status
              patchProjectExecutionStatus(pipelineId, "failed");
              reader.cancel();
              activeStreamController = null;
              return;
            }

            // Regular log line
            const logLine: LogLine = {
              timestamp: parsed.timestamp ?? new Date().toISOString(),
              tag: parsed.tag ?? parsed.state ?? "INFO",
              message: parsed.message ?? parsed.state ?? JSON.stringify(parsed),
              taskId: parsed.node_id ?? parsed.taskId ?? "",
              node_id: parsed.node_id ?? undefined,
              node_name: parsed.node_name ?? undefined,
            };
            set((state) => {
              const updates: Partial<PipelineExecutionState> = { logs: [...state.logs, logLine] };

              // Update per-node execution status based on the log stage
              const nodeId: string = parsed.node_id;
              const stage: string = parsed.stage ?? parsed.state ?? "";
              if (nodeId && stage) {
                let nodeStatus: "running" | "completed" | "failed" | null = null;
                if (stage.endsWith("_start") || stage === "bridge_read" || stage === "bridge_transform" || stage === "bridge_write") {
                  nodeStatus = "running";
                } else if (stage.endsWith("_complete") || stage.endsWith("_done") || stage === "load_complete" || stage === "component_skipped") {
                  nodeStatus = "completed";
                } else if (stage.endsWith("_failed")) {
                  nodeStatus = "failed";
                }
                if (nodeStatus) {
                  const newStatus = { ...state.nodeExecutionStatus, [nodeId]: nodeStatus };

                  // Handle compound node IDs from inlined sub-pipelines (format: "parentId::subId")
                  // Mark the parent run-transformation node as well
                  if (nodeId.includes("::")) {
                    const parentId = nodeId.split("::")[0];
                    if (parentId) {
                      // Parent should be "running" if any sub-node is running,
                      // only "completed" if it was previously running and this sub is completing,
                      // "failed" if any sub fails
                      if (nodeStatus === "failed") {
                        newStatus[parentId] = "failed";
                      } else if (nodeStatus === "running") {
                        newStatus[parentId] = "running";
                      } else if (nodeStatus === "completed") {
                        // Only mark parent as completed if it's not already failed
                        // and no other sub-nodes are still running
                        if (state.nodeExecutionStatus[parentId] !== "failed") {
                          newStatus[parentId] = "completed";
                        }
                      }
                    }
                  }

                  updates.nodeExecutionStatus = newStatus;
                }
              }

              return updates;
            });
          } catch {
            // Non-JSON line
            set((state) => ({
              logs: [...state.logs, { timestamp: new Date().toISOString(), tag: "INFO" as const, message: data, taskId: "" }],
            }));
          }
        }
      }

      // Stream ended without a proper _event:complete or _event:error event.
      // This can happen if the workflow finished before SSE fully connected.
      // Check the logs we received to determine if the pipeline actually failed.
      let inferredStatus: "completed" | "failed" = "completed";
      set((state) => {
        const lastLogs = state.logs;
        const hasErrorLog = lastLogs.some(
          (l) => l.tag === "ERROR" || l.tag === "ERR"
        );
        inferredStatus = hasErrorLog ? "failed" : "completed";
        return {
          currentExecution: state.currentExecution
            ? { ...state.currentExecution, phase: inferredStatus, completedAt: new Date().toISOString() }
            : null,
        };
      });
      patchProjectExecutionStatus(pipelineId, inferredStatus);
      activeStreamController = null;
    })
    .catch((err) => {
      if (err.name === "AbortError") return; // Intentional cancel

      // Auto-reconnect on network errors (connection timeout, etc.)
      // Only reconnect if the execution is still running
      const state = usePipelineExecutionStore.getState();
      const isStillRunning = state.currentExecution?.phase === "running";

      if (isStillRunning && reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttempts++;
        const delay = Math.min(2000 * reconnectAttempts, 10000);
        set((s) => ({
          logs: [...s.logs, {
            timestamp: new Date().toISOString(),
            tag: "INFO" as const,
            message: `Log stream reconnecting (attempt ${reconnectAttempts})...`,
            taskId: "",
          }],
        }));
        setTimeout(() => {
          startLogStream(pipelineId, runId, set);
        }, delay);
      } else {
        set({ error: `Log stream error: ${err.message}` });
      }
      activeStreamController = null;
    });
}

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineExecutionStore = create<PipelineExecutionStore>((set) => ({
  ...initialState,

  executePipeline: async (id, options = {}) => {
    set({ loading: true, error: null, logs: [], executionMetrics: null, dataPreview: null, nodeExecutionStatus: {} });

    try {
      // Save all progress (drafts + components) before execution to ensure
      // the backend has the latest node config (target table, mappings, etc.)
      await usePipelineBuilderStore.getState().saveAllProgress();

      // Force sync components for this specific pipeline
      const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
      const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
      const { generateCode } = await import("@/lib/pipeline-workspace/config-code-engine");
      const compStore = usePipelineComponentsStore.getState();
      const ws = useWorkspaceStore.getState();

      // Ensure every non-bridge, non-start node has a component with generated code.
      // This covers cases where nodes were added but never explicitly saved in the
      // code editor — the code is generated from node type + config and persisted.
      const BRIDGE_TYPES = new Set([
        "table-input", "multi-table-input",
        "table-output", "rewrite-table", "table-update",
        "start", "mapping", "s3-load",
      ]);
      for (const node of ws.nodes) {
        if (node.type === "start") continue;
        const cfg = node.config as Record<string, unknown>;
        const existing = compStore.componentsMap[id]?.[node.id];
        const connectionId = cfg.connectionId || cfg.connection_id;

        if (connectionId) {
          // Source node — build component config if missing
          if (!existing) {
            const targetDb = (cfg.targetDatabase as string) ?? "";
            const targetSch = (cfg.targetSchema as string) ?? "";
            const targetTbl = (cfg.targetTable as string) ?? "";
            const targetFqn = targetDb && targetSch && targetTbl
              ? `${targetDb}.${targetSch}.${targetTbl}` : targetTbl;
            let tableName = (cfg.table as string) ?? "";
            let schemaName = (cfg.schema as string) ?? "public";
            if (!tableName) {
              const selected = (cfg.selectedTables as string[]) ?? [];
              if (selected.length > 0) {
                const parts = selected[0].split(".");
                if (parts.length === 2) { schemaName = parts[0]; tableName = parts[1]; }
                else { tableName = selected[0]; }
              }
            }
            compStore.setComponent(node.id, {
              code: null, language: "sql", nodeTimeoutMs: null,
              config: {
                connection_id: connectionId, schema_name: schemaName, table_name: tableName,
                target_table: targetFqn, batch_size: 250000, file_format: "parquet",
                max_retries: 3, column_mappings: cfg.columnMappings ?? [], node_label: node.label,
                mode: cfg.mode ?? "basic", load_type: cfg.loadType ?? "full_load",
                data_selection: cfg.dataSelection ?? "", data_source_filter: cfg.dataSourceFilter ?? "",
                combine_filters: cfg.combineFilters ?? "and", row_limit: String(cfg.rowLimit ?? ""),
                sql_query: cfg.sqlQuery ?? "",
              },
            }, id);
          }
        } else if (!BRIDGE_TYPES.has(node.type)) {
          // Transform / SQL node — generate code if not already saved
          const hasCode = existing?.code && existing.code.trim().length > 0
            && !existing.code.includes("SELECT 1")
            && !existing.code.includes("{{");
          if (!hasCode) {
            try {
              const result = generateCode(node, "sql");
              const generatedSql = (result.code || "").trim();
              if (generatedSql && !generatedSql.includes("{{") && !generatedSql.includes("SELECT 1")) {
                compStore.setComponent(node.id, {
                  code: generatedSql,
                  language: "sql",
                  config: cfg,
                  nodeTimeoutMs: null,
                }, id);
              }
            } catch {
              // Code generation failed — skip, backend fallback will handle it
            }
          }
        }
      }

      // Now sync to backend
      const updatedCompStore = usePipelineComponentsStore.getState();
      if (updatedCompStore.componentsMap[id] && Object.keys(updatedCompStore.componentsMap[id]).length > 0) {
        await updatedCompStore.syncToBackend(id);
      }

      const res = await apiClient.post<ExecuteResponse>(
        `/pipelines/${id}/execute`,
        { dry_run: options.dry_run ?? false },
      );

      if (res.success && res.data) {
        const { run_id, status } = res.data;

        set({
          currentExecution: {
            id: run_id,
            phase: status === "running" ? "running" : "initialization",
            mode: options.dry_run ? "dry-run" : "run",
            tasks: [],
            startedAt: new Date().toISOString(),
          },
          loading: false,
        });

        // Set all pipeline nodes to "pending" for canvas visualization
        // Start node is marked as "completed" since it triggered the run
        try {
          const { useWorkspaceStore } = require("@/lib/pipeline-workspace/workspace-store");
          const wsNodes = useWorkspaceStore.getState().nodes;
          const statusMap: Record<string, "pending" | "completed"> = {};
          for (const n of wsNodes) {
            if (n.type === "start") {
              statusMap[n.id] = "completed";
            } else {
              statusMap[n.id] = "pending";
            }
          }
          set({ nodeExecutionStatus: statusMap });
        } catch { /* workspace store not available */ }

        // Optimistically mark project as running
        patchProjectExecutionStatus(id, "running", {
          run_id,
          mode: options.dry_run ? "dry_run" : "run",
        });

        // Start streaming logs via SSE
        startLogStream(id, run_id, set);
      } else {
        // Handle 409 — pipeline already running: open runner with existing run's logs
        const msg = res.message || "Failed to start execution";
        if (msg.includes("already has an active execution")) {
          // Extract the active run ID from the error message
          const runIdMatch = msg.match(/Active run ID:\s*([a-f0-9-]+)/i);
          const activeRunId = runIdMatch?.[1] || "";

          if (activeRunId) {
            // Set the current execution to the existing run and stream its logs
            set({
              currentExecution: {
                id: activeRunId,
                phase: "running",
                mode: options.dry_run ? "dry-run" : "run",
                tasks: [],
                startedAt: new Date().toISOString(),
              },
              loading: false,
              error: null,
            });
            // Start streaming logs from the existing run
            startLogStream(id, activeRunId, set);
          } else {
            set({ error: "Pipeline is already running.", loading: false });
          }
        } else {
          set({ error: msg, loading: false });
        }
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  attachToRun: (pipelineId, runId, mode) => {
    // Preserve the current phase if we already have this execution in-memory (e.g. paused state)
    const existing = usePipelineExecutionStore.getState().currentExecution;
    const preservedPhase = existing?.id === runId ? existing.phase : undefined;

    // If no preserved phase, try to infer from project execution status
    let initialPhase: "running" | "paused" | "failed" = "running";
    if (preservedPhase) {
      initialPhase = preservedPhase as "running" | "paused" | "failed";
    } else {
      try {
        const { usePipelineProjectsStore } = require("@/stores/pipeline-projects-store");
        const projects = usePipelineProjectsStore.getState().data;
        const project = projects.find((p: any) =>
          p.execution_status?.run_id === runId || p.execution_status?.pipeline_id === pipelineId
        );
        const projStatus = project?.execution_status?.status;
        if (projStatus === "paused") initialPhase = "paused";
        else if (projStatus === "failed") initialPhase = "failed";
      } catch { /* */ }
    }

    set({
      loading: false,
      error: null,
      logs: [],
      executionMetrics: null,
      dataPreview: null,
      currentExecution: {
        id: runId,
        phase: initialPhase,
        mode,
        tasks: existing?.id === runId ? existing.tasks : [],
        startedAt: existing?.id === runId ? existing.startedAt : new Date().toISOString(),
      },
    });
    startLogStream(pipelineId, runId, set);
  },

  cancelRun: async (id, runId) => {
    set({ loading: true, error: null });

    // Close the active SSE stream
    if (activeStreamController) {
      activeStreamController.abort();
      activeStreamController = null;
    }

    try {
      const res = await apiClient.post<unknown>(
        `/pipelines/${id}/runs/${runId}/cancel`,
        {},
      );

      if (res.success) {
        set((state) => ({
          currentExecution: state.currentExecution
            ? { ...state.currentExecution, phase: "failed", error: "Cancelled by user" }
            : null,
          loading: false,
        }));
        // Optimistically mark project as idle
        patchProjectExecutionStatus(id, "idle");
      } else {
        // If the run is no longer in "running" status (already completed/failed),
        // treat it as a successful cancel from the UI perspective
        const msg = res.message || "Failed to cancel execution";
        if (msg.includes("Cannot cancel run with status")) {
          set((state) => ({
            currentExecution: state.currentExecution
              ? { ...state.currentExecution, phase: "failed", error: "Cancelled by user" }
              : null,
            loading: false,
          }));
          // Optimistically mark project as idle
          patchProjectExecutionStatus(id, "idle");
        } else {
          set({ error: msg, loading: false });
        }
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  pauseRun: async (id, runId) => {
    set({ error: null });

    // Optimistic update — show paused immediately while API processes
    set((state) => ({
      currentExecution: state.currentExecution
        ? { ...state.currentExecution, phase: "paused" }
        : null,
    }));

    try {
      const res = await apiClient.post<unknown>(
        `/pipelines/${id}/runs/${runId}/pause`,
        {},
      );

      if (!res.success) {
        // Revert on failure
        set((state) => ({
          currentExecution: state.currentExecution
            ? { ...state.currentExecution, phase: "running" }
            : null,
          error: res.message || "Failed to pause execution",
        }));
      }
    } catch (e) {
      // Revert on error
      set((state) => ({
        currentExecution: state.currentExecution
          ? { ...state.currentExecution, phase: "running" }
          : null,
        error: (e as Error).message,
      }));
    }
  },

  resumeRun: async (id, runId) => {
    set({ error: null });

    // Optimistic update — show running immediately while API processes
    set((state) => ({
      currentExecution: state.currentExecution
        ? { ...state.currentExecution, phase: "running" }
        : null,
    }));

    try {
      const res = await apiClient.post<unknown>(
        `/pipelines/${id}/runs/${runId}/resume`,
        {},
      );

      if (!res.success) {
        // Revert on failure
        set((state) => ({
          currentExecution: state.currentExecution
            ? { ...state.currentExecution, phase: "paused" }
            : null,
          error: res.message || "Failed to resume execution",
        }));
      }
    } catch (e) {
      // Revert on error
      set((state) => ({
        currentExecution: state.currentExecution
          ? { ...state.currentExecution, phase: "paused" }
          : null,
        error: (e as Error).message,
      }));
    }
  },

  retryRun: async (id, runId, options) => {
    set({ loading: true, error: null, logs: [], executionMetrics: null, dataPreview: null, nodeExecutionStatus: {} });

    try {
      // Save all progress (drafts + components) before retry
      await usePipelineBuilderStore.getState().saveAllProgress();

      const fromFailed = options?.fromFailed ?? false;

      const res = await apiClient.post<ExecuteResponse & { retry_from_failed?: boolean }>(
        `/pipelines/${id}/runs/${runId}/retry`,
        { from_failed: fromFailed },
      );

      if (res.success && res.data) {
        const { run_id, status } = res.data;

        set({
          currentExecution: {
            id: run_id,
            phase: status === "running" ? "running" : "initialization",
            mode: "run",
            tasks: [],
            startedAt: new Date().toISOString(),
          },
          loading: false,
        });

        // Start streaming logs — for reset-based retry this connects to the
        // same workflow_id (new run), for fresh retry it's a new workflow
        startLogStream(id, run_id, set);
      } else {
        set({ error: res.message || "Failed to retry execution", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  executeNode: async (pipelineId, nodeId, options = {}) => {
    set({ loading: true, error: null, nodeRunResult: null, nodeRunActive: true });

    try {
      // Save all progress (drafts + components) before node execution
      await usePipelineBuilderStore.getState().saveAllProgress();

      // Ensure the target node has component code generated and synced
      try {
        const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
        const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
        const { generateCode } = await import("@/lib/pipeline-workspace/config-code-engine");
        const compStore = usePipelineComponentsStore.getState();
        const ws = useWorkspaceStore.getState();

        const node = ws.nodes.find((n) => n.id === nodeId);
        if (node && node.type !== "start") {
          const existing = compStore.componentsMap[pipelineId]?.[nodeId];
          const hasCode = existing?.code && existing.code.trim().length > 0
            && !existing.code.includes("SELECT 1")
            && !existing.code.includes("{{");

          if (!hasCode) {
            const result = generateCode(node, "sql");
            const generatedSql = (result.code || "").trim();
            if (generatedSql && !generatedSql.includes("{{") && !generatedSql.includes("SELECT 1")) {
              compStore.setComponent(nodeId, {
                code: generatedSql,
                language: "sql",
                config: node.config as Record<string, unknown>,
                nodeTimeoutMs: null,
              }, pipelineId);
            }
          }

          // Sync this node's component to backend
          const updatedCompStore = usePipelineComponentsStore.getState();
          if (updatedCompStore.componentsMap[pipelineId] && Object.keys(updatedCompStore.componentsMap[pipelineId]).length > 0) {
            await updatedCompStore.syncToBackend(pipelineId);
          }
        }
      } catch {
        // Code generation/sync failed — proceed anyway, backend will return 422 if no code
      }

      const res = await apiClient.post<NodeExecuteResponse>(
        `/pipelines/${pipelineId}/nodes/${nodeId}/execute`,
        options.params ?? {},
      );

      if (res.success && res.data) {
        const { run_id, status, node_id: executedNodeId } = res.data;

        // Set execution state so the pipeline runner panel shows progress
        set({
          currentExecution: {
            id: run_id,
            phase: status === "running" ? "running" : "initialization",
            mode: "run",
            tasks: [],
            startedAt: new Date().toISOString(),
          },
          loading: false,
          nodeRunActive: true,
          nodeExecutionStatus: { [executedNodeId]: "running" },
        });

        // Start streaming logs for this node run
        startLogStream(pipelineId, run_id, set);
      } else {
        set({
          nodeRunResult: {
            columns: [],
            rows: [],
            rowCount: 0,
            executionTimeMs: 0,
            error: res.message || "Node execution failed",
          },
          loading: false,
        });
      }
    } catch (e) {
      set({
        nodeRunResult: {
          columns: [],
          rows: [],
          rowCount: 0,
          executionTimeMs: 0,
          error: (e as Error).message,
        },
        loading: false,
      });
    }
  },

  fetchMetrics: async (pipelineId, runId) => {
    try {
      const res = await apiClient.get<Record<string, unknown>>(
        `/pipelines/${pipelineId}/runs/${runId}/metrics`,
      );
      if (res.success && res.data) {
        // Transform API response to the ExecutionMetrics shape the UI expects
        const raw = res.data as Record<string, unknown>;
        const aggregate = (raw.aggregate as Record<string, unknown>) ?? {};
        const nodes = (raw.nodes as Array<Record<string, unknown>>) ?? [];

        const totalRows = (aggregate.total_rows_produced as number) ?? 0;
        const totalDurationMs = (aggregate.total_duration_ms as number) ?? 0;

        // Build step durations from per-node data
        // Use node_name from logs if available, fall back to node_id
        const currentLogs = usePipelineExecutionStore.getState().logs ?? [];
        const nodeNameMap: Record<string, string> = {};
        for (const log of currentLogs) {
          if (log.node_id && log.node_name) {
            nodeNameMap[log.node_id] = log.node_name;
          }
        }

        const stepDurations = nodes.map((n) => ({
          step: (n.node_name as string) || nodeNameMap[(n.node_id as string)] || (n.node_id as string) || "unknown",
          durationMs: (n.duration_ms as number) ?? 0,
        }));

        const variableResults = raw.variable_results as Record<string, unknown> | undefined;

        const metrics: ExecutionMetrics = {
          rowsExtracted: totalRows,
          rowsTransformed: totalRows,
          rowsLoaded: totalRows,
          stepDurations,
          ...(variableResults ? { variableResults } : {}),
        };

        set({ executionMetrics: metrics });
      }
    } catch {
      // Metrics fetch failure is non-critical — don't set error state
    }
  },

  fetchPreview: async (pipelineId, runId) => {
    try {
      const res = await apiClient.get<{
        columns: string[];
        rows: unknown[][];
        row_count: number;
        total_count: number;
        offset: number;
        limit: number;
        has_more: boolean;
      }>(
        `/pipelines/${pipelineId}/runs/${runId}/preview`,
      );
      if (res.success && res.data) {
        const { columns, rows, total_count, offset, limit, has_more } = res.data;

        // Transform array rows into objects keyed by column name
        const objectRows = rows.map((row) => {
          const obj: Record<string, unknown> = {};
          columns.forEach((col, idx) => {
            obj[col] = (row as unknown[])[idx] ?? null;
          });
          return obj;
        });

        set({
          dataPreview: {
            columns,
            rows: objectRows,
            totalCount: total_count,
            offset,
            limit,
            hasMore: has_more,
          },
        });
      }
    } catch {
      // Preview fetch failure is non-critical — don't set error state
    }
  },

  fetchPreviewPage: async (pipelineId, runId, offset, limit) => {
    try {
      const res = await apiClient.get<{
        columns: string[];
        rows: unknown[][];
        row_count: number;
        total_count: number;
        offset: number;
        limit: number;
        has_more: boolean;
      }>(
        `/pipelines/${pipelineId}/runs/${runId}/preview?offset=${offset}&limit=${limit}`,
      );
      if (res.success && res.data) {
        const { columns, rows, total_count, has_more } = res.data;

        const objectRows = rows.map((row) => {
          const obj: Record<string, unknown> = {};
          columns.forEach((col, idx) => {
            obj[col] = (row as unknown[])[idx] ?? null;
          });
          return obj;
        });

        set({
          dataPreview: {
            columns,
            rows: objectRows,
            totalCount: total_count,
            offset,
            limit,
            hasMore: has_more,
          },
        });
      }
    } catch {
      // Page fetch failure is non-critical
    }
  },

  reset: () => {
    // Close any active stream
    if (activeStreamController) {
      activeStreamController.abort();
      activeStreamController = null;
    }
    set(initialState);
  },

  clearNodeRunResult: () => {
    set({ nodeRunResult: null, nodeRunActive: false });
  },
}));
