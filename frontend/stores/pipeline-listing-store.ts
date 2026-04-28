"use client";

import { create } from "zustand";
import { pipelines, pipelineRuns } from "@/lib/mock/generators";
import type { Pipeline, PipelineRun } from "@/lib/mock/generators/pipelines";

interface PipelineListingState {
  pipelines: Pipeline[];
  runs: PipelineRun[];
  removePipeline: (id: string) => void;
  removeRun: (id: string) => void;
}

export const usePipelineListingStore = create<PipelineListingState>((set) => ({
  pipelines: [...pipelines],
  runs: [...pipelineRuns],
  removePipeline: (id) =>
    set((s) => ({
      pipelines: s.pipelines.filter((p) => p.id !== id),
      runs: s.runs.filter((r) => r.pipelineId !== id),
    })),
  removeRun: (id) =>
    set((s) => ({ runs: s.runs.filter((r) => r.id !== id) })),
}));
