/**
 * Pipeline Projects Store — Manages pipeline project CRUD operations.
 *
 * Provides standard CRUD actions (fetchProjects, createProject, updateProject,
 * deleteProject) that call the /pipeline-projects API endpoints.
 *
 * Validates: Requirements 7.6
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface PipelineProject {
  id: string;
  workspace_id: string;
  name: string;
  slug: string;
  description: string | null;
  environment: "DEV" | "STAGING" | "PROD";
  status: "active" | "draft" | "archived";
  owner_id: string;
  default_runtime_id: string | null;
  tags: string[];
  settings: Record<string, unknown>;
  execution_status: PipelineExecutionStatus;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

/** Shape of the execution_status JSONB on PipelineProject. */
export interface PipelineExecutionStatus {
  status: "running" | "idle" | "paused" | "failed" | "completed" | "cancelled";
  run_id?: string;
  pipeline_id?: string;
  pipeline_name?: string;
  mode?: "run" | "dry_run";
  started_at?: string;
  triggered_by?: "manual" | "schedule" | "api" | "pipeline";
  run_log_id?: string;
  sse_stream_id?: string;
}

export interface PipelineProjectCreate {
  name: string;
  slug: string;
  description?: string;
  environment: "DEV" | "STAGING" | "PROD";
  status?: "active" | "draft" | "archived";
  default_runtime_id?: string;
  tags?: string[];
  settings?: Record<string, unknown>;
}

export interface PipelineProjectUpdate {
  name?: string;
  slug?: string;
  description?: string;
  environment?: "DEV" | "STAGING" | "PROD";
  status?: "active" | "draft" | "archived";
  default_runtime_id?: string | null;
  tags?: string[];
  settings?: Record<string, unknown>;
}

export interface PipelineProjectsState extends BaseStoreState<PipelineProject> {}

export interface PipelineProjectsActions extends BaseStoreActions<PipelineProject> {
  fetchProjects: (params?: Record<string, unknown>) => Promise<void>;
  createProject: (data: PipelineProjectCreate) => Promise<PipelineProject | null>;
  updateProject: (id: string, data: PipelineProjectUpdate) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineProjectsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineProjectsStore = create<
  PipelineProjectsState & PipelineProjectsActions
>((set, get) => ({
  ...initialState,

  // ── BaseStoreActions ────────────────────────────────────────────────────

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<PipelineProject[]>(
        "/pipeline-projects",
        params
      );
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<PipelineProject>(
        "/pipeline-projects",
        item
      );
      if (res.success) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<PipelineProject>(
        `/pipeline-projects/${id}`,
        item
      );
      if (res.success) {
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    const { data, selectedItem } = get();
    set({ loading: true, error: null });
    try {
      await apiClient.delete(`/pipeline-projects/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
        loading: false,
      });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set({ ...initialState }),

  // ── Named CRUD Actions (aliases for clarity) ────────────────────────────

  fetchProjects: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<PipelineProject[]>(
        "/pipeline-projects",
        params
      );
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  createProject: async (data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<PipelineProject>(
        "/pipeline-projects",
        data
      );
      if (res.success && res.data) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
        return res.data;
      } else {
        set({ error: res.message, loading: false });
        return null;
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
      return null;
    }
  },

  updateProject: async (id, data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<PipelineProject>(
        `/pipeline-projects/${id}`,
        data
      );
      if (res.success) {
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  deleteProject: async (id) => {
    const { data, selectedItem } = get();
    set({ loading: true, error: null });
    try {
      await apiClient.delete(`/pipeline-projects/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
        loading: false,
      });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },
}));
