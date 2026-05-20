/**
 * Pipelines Store — Single source of truth for pipeline CRUD.
 *
 * Data is stored in two layers:
 *   1. `data` — flat list (for global views like scheduling, overview)
 *   2. `projectPipelines` — keyed by projectId (for project-scoped views)
 *
 * This prevents cross-project data contamination when opening different projects.
 *
 * All pipeline data flows through this store:
 *   UI components → this store → apiClient → backend
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Pipeline, PipelineDraft, CanvasNode } from "@/lib/pipeline-workspace/types";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface PipelinesStoreExtras {
  /** Fetch a single pipeline by ID */
  fetchById: (id: string) => Promise<Pipeline | null>;
  /** Fetch pipelines for a specific project (isolated from global `data`) */
  fetchByProject: (projectId: string) => Promise<Pipeline[]>;
  /** Get cached pipelines for a project (no API call) */
  getProjectPipelines: (projectId: string) => Pipeline[];
  /** Persist drafts (canvas state) to the backend */
  saveDrafts: (id: string, drafts: PipelineDraft[]) => Promise<void>;
  /** Per-project pipeline cache */
  projectPipelines: Record<string, Pipeline[]>;
}

type PipelinesStore = BaseStoreState<Pipeline> &
  BaseStoreActions<Pipeline> &
  PipelinesStoreExtras;

const initialState: BaseStoreState<Pipeline> & { projectPipelines: Record<string, Pipeline[]> } = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  projectPipelines: {},
};

/**
 * Converts a frontend Pipeline object to snake_case for the backend API.
 */
function mapFrontendToBackend(item: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = { ...item };
  if ("pipelineType" in mapped) { mapped.pipeline_type = mapped.pipelineType; delete mapped.pipelineType; }
  if ("pipelineProjectId" in mapped) {
    if (mapped.pipelineProjectId != null) {
      mapped.pipeline_project_id = mapped.pipelineProjectId;
    }
    delete mapped.pipelineProjectId;
  }
  if ("systemRuntimeId" in mapped) {
    if (mapped.systemRuntimeId != null) {
      mapped.system_runtime_id = mapped.systemRuntimeId;
    }
    delete mapped.systemRuntimeId;
  }
  if ("successRate" in mapped) { mapped.success_rate = mapped.successRate; delete mapped.successRate; }
  if ("status" in mapped && typeof mapped.status === "string") { mapped.status = mapped.status.toLowerCase(); }
  if ("avgDuration" in mapped) { delete mapped.avgDuration; }
  if ("lastRunAt" in mapped) { delete mapped.lastRunAt; }
  if ("createdAt" in mapped) { delete mapped.createdAt; }
  if ("owner" in mapped) { delete mapped.owner; }
  // Remove any remaining undefined values (JSON.stringify omits them, causing backend to not receive the field)
  for (const key of Object.keys(mapped)) {
    if (mapped[key] === undefined) {
      delete mapped[key];
    }
  }
  return mapped;
}

/**
 * Maps a backend PipelineResponse to the frontend Pipeline interface.
 */
function mapBackendToFrontend(raw: Record<string, unknown>): Pipeline {
  // Map draft connections from backend snake_case to frontend camelCase
  const rawDrafts = (raw.drafts as Array<Record<string, unknown>> | undefined) ?? [];
  const mappedDrafts: PipelineDraft[] | undefined = rawDrafts.length > 0
    ? rawDrafts.map((draft) => ({
        id: String(draft.draft_id ?? draft.id ?? ""),
        name: String(draft.name ?? ""),
        nodes: (draft.nodes as CanvasNode[]) ?? [],
        connections: ((draft.connections as Array<Record<string, unknown>>) ?? []).map((conn) => ({
          id: String(conn.id ?? ""),
          sourceNodeId: String(conn.source_node ?? conn.sourceNodeId ?? ""),
          targetNodeId: String(conn.target_node ?? conn.targetNodeId ?? ""),
          sourceHandle: (((conn.config as Record<string, unknown>)?.source_handle as string) ?? conn.sourceHandle ?? "right") as "left" | "right",
          targetHandle: (((conn.config as Record<string, unknown>)?.target_handle as string) ?? conn.targetHandle ?? "left") as "left" | "right",
        })),
        savedAt: String(draft.saved_at ?? draft.savedAt ?? ""),
        nodeCount: Number(draft.node_count ?? draft.nodeCount ?? 0),
        connectionCount: Number(draft.connection_count ?? draft.connectionCount ?? 0),
        status: (draft.status as "draft" | "published") ?? "draft",
      }))
    : undefined;

  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    description: String(raw.description ?? ""),
    status: (String(raw.status ?? "draft").toUpperCase() as Pipeline["status"]),
    environment: (raw.environment as Pipeline["environment"]) ?? "DEV",
    pipelineType: (raw.pipeline_type as Pipeline["pipelineType"]) ?? "orchestration",
    pipelineProjectId: raw.pipeline_project_id ? String(raw.pipeline_project_id) : undefined,
    systemRuntimeId: raw.system_runtime_id ? String(raw.system_runtime_id) : undefined,
    drafts: mappedDrafts,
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

  /**
   * Fetch all pipelines (global, unscoped).
   * Used by overview dashboard, scheduling page, etc.
   */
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

  /**
   * Fetch pipelines for a specific project.
   * Stores result in `projectPipelines[projectId]` — isolated from global `data`.
   * Returns the fetched pipelines directly for immediate use.
   */
  fetchByProject: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<unknown[]>("/pipelines", {
        pipeline_project_id: projectId,
      });
      if (!res.success) {
        set({ error: res.message, loading: false });
        return [];
      }
      const rawData = res.data;
      const pipelines = (Array.isArray(rawData) ? rawData : []).map((item) =>
        mapBackendToFrontend(item as Record<string, unknown>),
      );
      set((s) => ({
        projectPipelines: { ...s.projectPipelines, [projectId]: pipelines },
        loading: false,
      }));
      return pipelines;
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
      return [];
    }
  },

  /**
   * Get cached pipelines for a project (no API call).
   */
  getProjectPipelines: (projectId) => {
    return get().projectPipelines[projectId] ?? [];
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
      const res = await apiClient.post<unknown>("/pipelines", mapFrontendToBackend(item as Record<string, unknown>));
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => {
          const newData = [...s.data, pipeline];
          const newProjectPipelines = { ...s.projectPipelines };
          if (pipeline.pipelineProjectId) {
            const existing = newProjectPipelines[pipeline.pipelineProjectId] ?? [];
            newProjectPipelines[pipeline.pipelineProjectId] = [...existing, pipeline];
          }
          return { data: newData, projectPipelines: newProjectPipelines, loading: false };
        });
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
      const res = await apiClient.put<unknown>(`/pipelines/${id}`, mapFrontendToBackend(item as Record<string, unknown>));
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => {
          const newData = s.data.map((d) => (d.id === id ? pipeline : d));
          const newProjectPipelines = { ...s.projectPipelines };
          if (pipeline.pipelineProjectId) {
            const existing = newProjectPipelines[pipeline.pipelineProjectId] ?? [];
            newProjectPipelines[pipeline.pipelineProjectId] = existing.map((d) =>
              d.id === id ? pipeline : d,
            );
          }
          return { data: newData, projectPipelines: newProjectPipelines, loading: false };
        });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    const { data, selectedItem } = get();
    try {
      await apiClient.delete(`/pipelines/${id}`);
      const removed = data.find((d) => d.id === id);
      set((s) => {
        const newData = s.data.filter((d) => d.id !== id);
        const newProjectPipelines = { ...s.projectPipelines };
        if (removed?.pipelineProjectId) {
          const existing = newProjectPipelines[removed.pipelineProjectId] ?? [];
          newProjectPipelines[removed.pipelineProjectId] = existing.filter((d) => d.id !== id);
        }
        return {
          data: newData,
          projectPipelines: newProjectPipelines,
          selectedItem: selectedItem?.id === id ? null : selectedItem,
        };
      });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  saveDrafts: async (id, drafts) => {
    try {
      const res = await apiClient.put<unknown>(`/pipelines/${id}`, { drafts });
      if (res.success && res.data) {
        const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
        set((s) => {
          const newData = s.data.map((d) => (d.id === id ? pipeline : d));
          const newProjectPipelines = { ...s.projectPipelines };
          if (pipeline.pipelineProjectId) {
            const existing = newProjectPipelines[pipeline.pipelineProjectId] ?? [];
            newProjectPipelines[pipeline.pipelineProjectId] = existing.map((d) =>
              d.id === id ? pipeline : d,
            );
          }
          return { data: newData, projectPipelines: newProjectPipelines };
        });
      } else {
        set({ error: res.message });
      }
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set({ ...initialState, projectPipelines: {} }),
}));
