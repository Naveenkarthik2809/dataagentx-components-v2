/**
 * Pipelines Store — Single source of truth for pipeline CRUD.
 *
 * All pipeline data flows through this store:
 *   UI components → this store → apiClient → backend
 *
 * Other stores (pipeline-listing-store, pipeline-builder-store) delegate
 * persistence operations here.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Pipeline, PipelineDraft } from "@/lib/pipeline-workspace/types";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface PipelinesStoreExtras {
  /** Fetch a single pipeline by ID */
  fetchById: (id: string) => Promise<Pipeline | null>;
  /** Persist drafts (canvas state) to the backend */
  saveDrafts: (id: string, drafts: PipelineDraft[]) => Promise<void>;
}

type PipelinesStore = BaseStoreState<Pipeline> &
  BaseStoreActions<Pipeline> &
  PipelinesStoreExtras;

const initialState: BaseStoreState<Pipeline> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

/**
 * Maps a backend PipelineResponse to the frontend Pipeline interface.
 * The backend returns snake_case fields with UUIDs; the frontend uses
 * camelCase with simpler string fields.
 */
function mapBackendToFrontend(raw: Record<string, unknown>): Pipeline {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    description: String(raw.description ?? ""),
    status: (raw.status as Pipeline["status"]) ?? "DRAFT",
    environment: (raw.environment as Pipeline["environment"]) ?? "DEV",
    pipelineType: (raw.pipeline_type as Pipeline["pipelineType"]) ?? "orchestration",
    pipelineProjectId: raw.pipeline_project_id ? String(raw.pipeline_project_id) : undefined,
    systemRuntimeId: raw.system_runtime_id ? String(raw.system_runtime_id) : undefined,
    drafts: (raw.drafts as PipelineDraft[] | undefined) ?? undefined,
    schedule: raw.schedule ? String(raw.schedule) : "Manual",
    lastRunAt: String(raw.updated_at ?? raw.created_at ?? new Date().toISOString()),
    createdAt: String(raw.created_at ?? new Date().toISOString()),
    owner: String(raw.owner_id ?? ""),
    successRate: Number(raw.success_rate ?? 0),
    avgDuration: raw.avg_duration_ms ? `${raw.avg_duration_ms}ms` : "0s",
  };
}

export const usePipelinesStore = create<PipelinesStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<unknown[]>("/pipelines", params);
      const pipelines = (Array.isArray(res.data) ? res.data : []).map((item) =>
        mapBackendToFrontend(item as Record<string, unknown>),
      );
      set({ data: pipelines, meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchById: async (id) => {
    try {
      const res = await apiClient.get<unknown>(`/pipelines/${id}`);
      if (res.success && res.data) {
        return mapBackendToFrontend(res.data as Record<string, unknown>);
      }
      return null;
    } catch {
      return null;
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<unknown>("/pipelines", item);
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => ({ data: [...s.data, pipeline], loading: false }));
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
      const res = await apiClient.put<unknown>(`/pipelines/${id}`, item);
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? pipeline : d)),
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
    set({ loading: true, error: null });
    try {
      const res = await apiClient.delete(`/pipelines/${id}`);
      if (res.success) {
        set((s) => ({
          data: s.data.filter((d) => d.id !== id),
          selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  saveDrafts: async (id, drafts) => {
    try {
      const res = await apiClient.put<unknown>(`/pipelines/${id}`, { drafts });
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? pipeline : d)),
        }));
      } else {
        set({ error: res.message });
      }
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set(initialState),
}));
