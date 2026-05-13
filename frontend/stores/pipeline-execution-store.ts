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
  status: string;
  duration_ms: number;
  columns?: string[];
  rows?: Record<string, unknown>[];
  row_count?: number;
  error?: string;
}

// ── State & Actions ─────────────────────────────────────────────────────────

interface PipelineExecutionState {
  currentExecution: PipelineExecution | null;
  logs: LogLine[];
  executionMetrics: ExecutionMetrics | null;
  dataPreview: { columns: string[]; rows: Record<string, unknown>[] } | null;
  nodeRunResult: NodeRunResult | null;
  loading: boolean;
  error: string | null;
}

interface PipelineExecutionActions {
  /** Execute a full pipeline (run or dry-run). Starts SSE log streaming. */
  executePipeline: (id: string, options?: ExecutePipelineOptions) => Promise<void>;
  /** Cancel a running pipeline execution. */
  cancelRun: (id: string, runId: string) => Promise<void>;
  /** Retry a failed pipeline execution. */
  retryRun: (id: string, runId: string) => Promise<void>;
  /** Execute a single node in isolation. */
  executeNode: (pipelineId: string, nodeId: string, options?: ExecuteNodeOptions) => Promise<void>;
  /** Fetch execution metrics for a completed run. */
  fetchMetrics: (pipelineId: string, runId: string) => Promise<void>;
  /** Fetch data preview for a completed run. */
  fetchPreview: (pipelineId: string, runId: string) => Promise<void>;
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
  loading: false,
  error: null,
};

// ── SSE Helper ──────────────────────────────────────────────────────────────

/** Active EventSource reference for cleanup on cancel/reset. */
let activeEventSource: EventSource | null = null;

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
}

function getAuthToken(): string {
  if (typeof window !== "undefined") {
    const match = document.cookie
      .split("; ")
      .find((c) => c.startsWith("access_token="));
    return match ? decodeURIComponent(match.split("=")[1]) : "";
  }
  return "";
}

/**
 * Starts an SSE connection to stream execution logs.
 * Appends each log line to the store as it arrives.
 */
function startLogStream(
  pipelineId: string,
  runId: string,
  set: (partial: Partial<PipelineExecutionState> | ((state: PipelineExecutionState) => Partial<PipelineExecutionState>)) => void,
): void {
  // Close any existing stream
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
  }

  const baseUrl = getBaseUrl();
  const token = getAuthToken();
  const url = `${baseUrl}/api/v1/pipelines/${pipelineId}/runs/${runId}/logs/stream?token=${encodeURIComponent(token)}`;

  const eventSource = new EventSource(url);
  activeEventSource = eventSource;

  eventSource.onmessage = (event) => {
    try {
      const logLine = JSON.parse(event.data) as LogLine;
      set((state) => ({
        logs: [...state.logs, logLine],
      }));
    } catch {
      // Non-JSON message — treat as plain text log
      const plainLog: LogLine = {
        timestamp: new Date().toISOString(),
        tag: "INFO",
        message: event.data,
        taskId: "",
      };
      set((state) => ({
        logs: [...state.logs, plainLog],
      }));
    }
  };

  eventSource.addEventListener("complete", (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      set({
        currentExecution: {
          id: runId,
          phase: "completed",
          mode: "run",
          tasks: [],
          startedAt: data.started_at ?? new Date().toISOString(),
          completedAt: data.completed_at ?? new Date().toISOString(),
        },
      });
    } catch {
      set((state) => ({
        currentExecution: state.currentExecution
          ? { ...state.currentExecution, phase: "completed", completedAt: new Date().toISOString() }
          : null,
      }));
    }
    eventSource.close();
    activeEventSource = null;
  });

  eventSource.addEventListener("error", (event) => {
    // SSE "error" event can be a stream-level error or a connection close
    const errorEvent = event as MessageEvent;
    if (errorEvent.data) {
      try {
        const data = JSON.parse(errorEvent.data);
        set({
          error: data.message ?? "Execution failed",
          currentExecution: {
            id: runId,
            phase: "failed",
            mode: "run",
            tasks: [],
            startedAt: new Date().toISOString(),
            error: data.message,
          },
        });
      } catch {
        set({ error: "Execution stream error" });
      }
    }
    eventSource.close();
    activeEventSource = null;
  });

  eventSource.onerror = () => {
    // Connection error — the stream may have ended normally
    eventSource.close();
    activeEventSource = null;
  };
}

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineExecutionStore = create<PipelineExecutionStore>((set) => ({
  ...initialState,

  executePipeline: async (id, options = {}) => {
    set({ loading: true, error: null, logs: [], executionMetrics: null, dataPreview: null });

    try {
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

        // Start streaming logs via SSE
        startLogStream(id, run_id, set);
      } else {
        set({ error: res.message || "Failed to start execution", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  cancelRun: async (id, runId) => {
    set({ loading: true, error: null });

    // Close the active SSE stream
    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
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
      } else {
        set({ error: res.message || "Failed to cancel execution", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  retryRun: async (id, runId) => {
    set({ loading: true, error: null, logs: [], executionMetrics: null, dataPreview: null });

    try {
      const res = await apiClient.post<ExecuteResponse>(
        `/pipelines/${id}/runs/${runId}/retry`,
        {},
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

        // Start streaming logs for the new run
        startLogStream(id, run_id, set);
      } else {
        set({ error: res.message || "Failed to retry execution", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  executeNode: async (pipelineId, nodeId, options = {}) => {
    set({ loading: true, error: null, nodeRunResult: null });

    try {
      const res = await apiClient.post<NodeExecuteResponse>(
        `/pipelines/${pipelineId}/nodes/${nodeId}/execute`,
        options.params ?? {},
      );

      if (res.success && res.data) {
        const { status, duration_ms, columns, rows, row_count, error } = res.data;

        const result: NodeRunResult = {
          columns: columns ?? [],
          rows: rows ?? [],
          rowCount: row_count ?? rows?.length ?? 0,
          executionTimeMs: duration_ms,
          error: status === "failed" ? (error ?? "Node execution failed") : undefined,
        };

        set({ nodeRunResult: result, loading: false });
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
      const res = await apiClient.get<ExecutionMetrics>(
        `/pipelines/${pipelineId}/runs/${runId}/metrics`,
      );
      if (res.success && res.data) {
        set({ executionMetrics: res.data });
      }
    } catch {
      // Metrics fetch failure is non-critical — don't set error state
    }
  },

  fetchPreview: async (pipelineId, runId) => {
    try {
      const res = await apiClient.get<{ columns: string[]; rows: Record<string, unknown>[] }>(
        `/pipelines/${pipelineId}/runs/${runId}/preview`,
      );
      if (res.success && res.data) {
        set({ dataPreview: res.data });
      }
    } catch {
      // Preview fetch failure is non-critical — don't set error state
    }
  },

  reset: () => {
    // Close any active SSE stream
    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
    }
    set(initialState);
  },

  clearNodeRunResult: () => {
    set({ nodeRunResult: null });
  },
}));
