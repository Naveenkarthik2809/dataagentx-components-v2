/**
 * Pipeline Runs Store — Fetches run history for pipelines from
 * GET /transfer-runs?runner_type=pipeline
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Types ────────────────────────────────────────────────────────────────────

export type RunStatus = "success" | "failed" | "running" | "cancelled" | "pending";
export type RunMode = "run" | "dry_run";
export type RunPhase = "initialization" | "running" | "completed" | "failed" | "cancelled";
export type TriggeredBy = "manual" | "schedule" | "api" | "pipeline";

export interface PipelineRun {
  id: string;
  runner_id: string;
  runner_type: string;
  status: RunStatus;
  mode: RunMode;
  phase: RunPhase;
  triggered_by: TriggeredBy;
  started_at: string | null;
  completed_at: string | null;
  duration_ms: number | null;
  error: string | null;
  metrics: Record<string, unknown> | null;
  workspace_id: string;
  created_at: string;
  updated_at: string;
  // Joined from pipeline
  pipeline_name?: string;
  pipeline_id?: string;
}

export interface PipelineMeta {
  id: string;
  name: string;
}

interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface PipelineRunsState {
  runs: PipelineRun[];
  pipelines: PipelineMeta[];
  meta: PaginationMeta | null;
  loading: boolean;
  error: string | null;
}

interface PipelineRunsActions {
  fetchRuns: (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    mode?: string;
    triggered_by?: string;
    pipeline_id?: string;
  }) => Promise<void>;
  fetchPipelines: () => Promise<void>;
  reset: () => void;
}

type PipelineRunsStore = PipelineRunsState & PipelineRunsActions;

// ── Initial state ────────────────────────────────────────────────────────────

const initialState: PipelineRunsState = {
  runs: [],
  pipelines: [],
  meta: null,
  loading: false,
  error: null,
};

// ── Store ────────────────────────────────────────────────────────────────────

export const usePipelineRunsStore = create<PipelineRunsStore>((set) => ({
  ...initialState,

  fetchRuns: async (params = {}) => {
    set({ loading: true, error: null });
    try {
      const query: Record<string, string | number> = {
        runner_type: "pipeline",
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 20,
      };
      if (params.status) query.status = params.status;
      if (params.mode) query.mode = params.mode;
      if (params.triggered_by) query.triggered_by = params.triggered_by;

      const res = await apiClient.get<PipelineRun[]>("/runs", query);
      const runs: PipelineRun[] = Array.isArray(res.data) ? res.data : [];

      set({
        runs,
        meta: res.meta
          ? {
              page: (res.meta as unknown as Record<string, number>).page ?? 1,
              pageSize: (res.meta as unknown as Record<string, number>).pageSize ?? 20,
              total: (res.meta as unknown as Record<string, number>).total ?? 0,
              totalPages: (res.meta as unknown as Record<string, number>).totalPages ?? 1,
            }
          : null,
        loading: false,
      });

      // Resolve pipeline names for each unique runner_id
      const uniqueIds = [...new Set(runs.map((r) => r.runner_id).filter(Boolean))];
      if (uniqueIds.length > 0) {
        const results = await Promise.allSettled(
          uniqueIds.map((id) =>
            apiClient.get<{ id: string; name: string }>(`/pipelines/${id}`),
          ),
        );
        const pipelines: PipelineMeta[] = results
          .filter((r) => r.status === "fulfilled")
          .map((r) => { const v = (r as PromiseFulfilledResult<{ data: { id: string; name: string } }>).value; return { id: v.data?.id, name: v.data?.name }; })
          .filter((p) => p.id && p.name);
        set({ pipelines });
      }
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Failed to fetch runs", loading: false });
    }
  },

  fetchPipelines: async () => {
    try {
      const res = await apiClient.get<PipelineMeta[]>("/pipelines", { pageSize: 200 });
      set({ pipelines: Array.isArray(res.data) ? res.data : [] });
    } catch {
      // non-critical
    }
  },

  reset: () => set(initialState),
}));
