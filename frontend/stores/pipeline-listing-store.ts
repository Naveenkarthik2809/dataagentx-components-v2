"use client";

import { create } from "zustand";
import type { PipelineRun } from "@/lib/mock/generators/pipelines";
import { usePipelineProjectsStore, type PipelineProject } from "@/stores/pipeline-projects-store";

/**
 * Query parameters for fetching pipeline projects from the backend.
 * Supports server-side search, filtering, sorting, and pagination.
 */
export interface PipelineListingParams {
  search?: string;
  status?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

interface PipelineListingState {
  projects: PipelineProject[];
  runs: PipelineRun[];
  loading: boolean;
  error: string | null;
  /**
   * Fetch pipeline projects from the backend API exclusively.
   * All search, sort, and filter operations are performed server-side
   * via query parameters passed to GET /pipeline-projects.
   */
  fetchProjects: (params?: PipelineListingParams) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  removeRun: (id: string) => void;
}

export const usePipelineListingStore = create<PipelineListingState>((set) => ({
  projects: [],
  runs: [],
  loading: false,
  error: null,

  fetchProjects: async (params) => {
    set({ loading: true, error: null });
    try {
      // Build query params for server-side search/sort/filter
      const queryParams: Record<string, unknown> = {};
      if (params?.search) queryParams.search = params.search;
      if (params?.status) queryParams.status = params.status;
      if (params?.sort) queryParams.sort = params.sort;
      if (params?.order) queryParams.order = params.order;
      if (params?.page) queryParams.page = params.page;
      if (params?.pageSize) queryParams.page_size = params.pageSize;

      // Delegate to the pipeline-projects store which handles the API call
      await usePipelineProjectsStore.getState().fetchProjects(queryParams);
      const backendProjects = usePipelineProjectsStore.getState().data;
      set({ projects: backendProjects, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  removeProject: async (id) => {
    try {
      // Delegate delete to the pipeline-projects store (hits the backend)
      await usePipelineProjectsStore.getState().deleteProject(id);
      set((s) => ({
        projects: s.projects.filter((p) => p.id !== id),
      }));
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  removeRun: (id) =>
    set((s) => ({ runs: s.runs.filter((r) => r.id !== id) })),
}));
