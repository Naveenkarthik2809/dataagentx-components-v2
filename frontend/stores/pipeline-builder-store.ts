/**
 * Pipeline Builder Store — Manages pipeline list, creation, and active pipeline selection.
 */

import { create } from "zustand";
import type { PipelineListItem, CreatePipelineFormData } from "@/lib/pipeline-workspace/types";
import { mockPipelineList, defaultNodes, defaultConnections } from "@/lib/pipeline-workspace/mock-data";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Interfaces ──────────────────────────────────────────────────────────────

interface PipelineBuilderState {
  pipelines: PipelineListItem[];
  currentPipelineId: string | null;
  loading: boolean;
  error: string | null;
}

interface PipelineBuilderActions {
  loadPipelines: () => void;
  createPipeline: (data: CreatePipelineFormData) => string;
  deletePipeline: (id: string) => void;
  openPipeline: (id: string) => void;
  closePipeline: () => void;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineBuilderStore = create<PipelineBuilderState & PipelineBuilderActions>(
  (set, get) => ({
    // ── Initial State ─────────────────────────────────────────────────────
    pipelines: [],
    currentPipelineId: null,
    loading: false,
    error: null,

    // ── Actions ───────────────────────────────────────────────────────────

    loadPipelines: () => {
      set({ loading: true });
      set({ pipelines: mockPipelineList, loading: false });
    },

    createPipeline: (data) => {
      const id = `pl-${Date.now()}`;
      const newPipeline: PipelineListItem = {
        id,
        name: data.name,
        project: data.project,
        type: data.type,
        version: data.version,
        environment: data.environment,
        status: "DRAFT",
        lastUpdated: "Just now",
        nodeCount: 0,
        connectionCount: 0,
      };
      set((s) => ({
        pipelines: [...s.pipelines, newPipeline],
        currentPipelineId: id,
      }));
      return id;
    },

    deletePipeline: (id) => {
      set((s) => ({
        pipelines: s.pipelines.filter((p) => p.id !== id),
        currentPipelineId: s.currentPipelineId === id ? null : s.currentPipelineId,
      }));
    },

    openPipeline: (id) => {
      set({ currentPipelineId: id });

      const pipeline = get().pipelines.find((p) => p.id === id);
      if (pipeline && pipeline.id === "pl-1") {
        useWorkspaceStore.setState({ nodes: defaultNodes, connections: defaultConnections });
      } else {
        useWorkspaceStore.setState({ nodes: [], connections: [] });
      }
    },

    closePipeline: () => {
      set({ currentPipelineId: null });
    },
  }),
);
