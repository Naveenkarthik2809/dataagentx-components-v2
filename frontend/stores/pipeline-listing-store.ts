"use client";

import { create } from "zustand";
import type { Pipeline, PipelineRun } from "@/lib/mock/generators/pipelines";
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
  removePipeline: (id: string) => void;
  removeRun: (id: string) => void;
  getAllPipelines: () => Pipeline[];
}

export const usePipelineListingStore = create<PipelineListingState>((set, get) => ({
  pipelines: [],
  runs: [],
  removePipeline: (id) =>
    set((s) => ({
      pipelines: s.pipelines.filter((p) => p.id !== id),
      runs: s.runs.filter((r) => r.pipelineId !== id),
    })),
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
