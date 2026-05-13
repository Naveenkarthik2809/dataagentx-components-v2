"use client";

import { create } from "zustand";
import type { PipelineRun } from "@/lib/mock/generators/pipelines";
import { usePipelinesStore } from "@/stores/pipelines-store";
import type { Pipeline } from "@/lib/pipeline-workspace/types";

/**
 * Query parameters for fetching pipelines from the backend.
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
  pipelines: Pipeline[];
  runs: PipelineRun[];
  loading: boolean;
  error: string | null;
  /**
   * Fetch pipelines from the backend API exclusively.
   * All search, sort, and filter operations are performed server-side
   * via query parameters passed to GET /pipelines.
   */
  fetchPipelines: (params?: PipelineListingParams) => Promise<void>;
  removePipeline: (id: string) => Promise<void>;
  removeRun: (id: string) => void;
}

export const usePipelineListingStore = create<PipelineListingState>((set) => ({
  pipelines: [],
  runs: [],
  loading: false,
  error: null,

  fetchPipelines: async (params) => {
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

      // Delegate to the pipelines store which handles the API call
      await usePipelinesStore.getState().fetch(queryParams);
      const backendPipelines = usePipelinesStore.getState().data;
      set({ pipelines: backendPipelines, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  removePipeline: async (id) => {
    try {
      // Delegate delete to the pipelines store (hits the backend)
      await usePipelinesStore.getState().remove(id);
      set((s) => ({
        pipelines: s.pipelines.filter((p) => p.id !== id),
        runs: s.runs.filter((r) => r.pipelineId !== id),
      }));
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  removeRun: (id) =>
    set((s) => ({ runs: s.runs.filter((r) => r.id !== id) })),
}));
