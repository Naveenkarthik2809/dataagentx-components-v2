"use client";

import { create } from "zustand";
import type { Pipeline, PipelineRun } from "@/lib/mock/generators/pipelines";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { PipelineListItem } from "@/lib/pipeline-workspace/types";

/**
 * Converts a PipelineListItem (from builder store) to the Pipeline format
 * used by the listing/dashboard.
 */
function builderPipelineToListing(item: PipelineListItem): Pipeline {
  const statusMap: Record<string, Pipeline["status"]> = {
    DRAFT: "draft",
    ACTIVE: "active",
    DEPRECATED: "paused",
  };
  return {
    id: item.id,
    name: item.name,
    description: `Pipeline for ${item.name.toLowerCase().replace(/_/g, " ")}`,
    status: statusMap[item.status] || "draft",
    schedule: "Manual",
    lastRunAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    owner: "Current User",
    successRate: 0,
    avgDuration: "0s",
  };
}

interface PipelineListingState {
  pipelines: Pipeline[];
  runs: PipelineRun[];
  loading: boolean;
  error: string | null;
  /** Fetch pipelines from the backend via the pipelines store */
  fetchPipelines: (params?: Record<string, unknown>) => Promise<void>;
  removePipeline: (id: string) => Promise<void>;
  removeRun: (id: string) => void;
  /** Returns backend pipelines merged with any unsaved builder pipelines */
  getAllPipelines: () => Pipeline[];
}

export const usePipelineListingStore = create<PipelineListingState>((set, get) => ({
  pipelines: [],
  runs: [],
  loading: false,
  error: null,

  fetchPipelines: async (params) => {
    set({ loading: true, error: null });
    try {
      // Delegate to the pipelines store which handles the API call
      await usePipelinesStore.getState().fetch(params);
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

  getAllPipelines: () => {
    const { pipelines: listingPipelines } = get();
    const builderPipelines = usePipelineBuilderStore.getState().pipelines;
    // Convert builder pipelines and merge, avoiding duplicates by ID
    const listingIds = new Set(listingPipelines.map((p) => p.id));
    const converted = builderPipelines
      .filter((bp) => !listingIds.has(bp.id))
      .map(builderPipelineToListing);
    return [...listingPipelines, ...converted];
  },
}));
