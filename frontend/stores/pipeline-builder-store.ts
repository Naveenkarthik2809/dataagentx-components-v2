/**
 * Pipeline Builder Store — Manages pipeline list, creation, deletion,
 * and per-pipeline canvas state persistence.
 */

import { create } from "zustand";
import type {
  PipelineListItem,
  CreatePipelineFormData,
  CanvasNode,
  CanvasConnection,
} from "@/lib/pipeline-workspace/types";
import { mockPipelineList } from "@/lib/pipeline-workspace/mock/pipeline-builder-mock";
import { defaultNodes, defaultConnections } from "@/lib/pipeline-workspace/mock-data";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Interfaces ──────────────────────────────────────────────────────────────

interface PipelineBuilderState {
  pipelines: PipelineListItem[];
  currentPipelineId: string | null;
  loading: boolean;
  error: string | null;
  pipelineCanvasMap: Record<string, { nodes: CanvasNode[]; connections: CanvasConnection[] }>;
}

interface PipelineBuilderActions {
  loadPipelines: () => void;
  createPipeline: (data: CreatePipelineFormData) => string;
  deletePipeline: (id: string) => void;
  openPipeline: (id: string) => void;
  closePipeline: () => void;
  syncCanvasState: () => void;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineBuilderStore = create<PipelineBuilderState & PipelineBuilderActions>(
  (set, get) => ({
    // ── Initial State ─────────────────────────────────────────────────────
    pipelines: [],
    currentPipelineId: null,
    loading: false,
    error: null,
    pipelineCanvasMap: {
      "pl-1": { nodes: defaultNodes, connections: defaultConnections },
    },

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
        nodeCount: 1,
        connectionCount: 0,
      };

      // Default "Start" node for every new pipeline
      const startNode: CanvasNode = {
        id: "node-start",
        type: "start",
        label: "Start",
        position: { x: 100, y: 200 },
        width: 180,
        height: 48,
        selected: false,
        config: { nodeMode: "output-only" },
      };

      set((s) => ({
        pipelines: [...s.pipelines, newPipeline],
        currentPipelineId: id,
        pipelineCanvasMap: {
          ...s.pipelineCanvasMap,
          [id]: { nodes: [startNode], connections: [] },
        },
      }));

      // Load canvas with start node and set pipeline name in workspace store
      useWorkspaceStore.setState({
        nodes: [startNode],
        connections: [],
        pipelineName: data.name,
      });

      return id;
    },

    deletePipeline: (id) => {
      set((s) => {
        const { [id]: _, ...restCanvasMap } = s.pipelineCanvasMap;
        return {
          pipelines: s.pipelines.filter((p) => p.id !== id),
          currentPipelineId: s.currentPipelineId === id ? null : s.currentPipelineId,
          pipelineCanvasMap: restCanvasMap,
        };
      });
    },

    openPipeline: (id) => {
      const { currentPipelineId, pipelineCanvasMap } = get();

      // Save current pipeline's canvas state before switching
      if (currentPipelineId) {
        const ws = useWorkspaceStore.getState();
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [currentPipelineId]: { nodes: ws.nodes, connections: ws.connections },
          },
          pipelines: s.pipelines.map((p) =>
            p.id === currentPipelineId
              ? { ...p, nodeCount: ws.nodes.length, connectionCount: ws.connections.length, lastUpdated: "Just now" }
              : p,
          ),
        }));
      }

      // Set the new current pipeline
      set({ currentPipelineId: id });

      // Load target pipeline's canvas state
      const canvasState = get().pipelineCanvasMap[id];
      const pipeline = get().pipelines.find((p) => p.id === id);

      useWorkspaceStore.setState({
        nodes: canvasState?.nodes ?? [],
        connections: canvasState?.connections ?? [],
        pipelineName: pipeline?.name ?? "Untitled Pipeline",
      });

      // Sync counts after loading
      get().syncCanvasState();
    },

    closePipeline: () => {
      const { currentPipelineId } = get();

      // Save current pipeline's canvas state before closing
      if (currentPipelineId) {
        const ws = useWorkspaceStore.getState();
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [currentPipelineId]: { nodes: ws.nodes, connections: ws.connections },
          },
          pipelines: s.pipelines.map((p) =>
            p.id === currentPipelineId
              ? { ...p, nodeCount: ws.nodes.length, connectionCount: ws.connections.length, lastUpdated: "Just now" }
              : p,
          ),
        }));
      }

      set({ currentPipelineId: null });
    },

    syncCanvasState: () => {
      const { currentPipelineId } = get();
      if (!currentPipelineId) return;

      const ws = useWorkspaceStore.getState();
      set((s) => ({
        pipelines: s.pipelines.map((p) =>
          p.id === currentPipelineId
            ? { ...p, nodeCount: ws.nodes.length, connectionCount: ws.connections.length }
            : p,
        ),
      }));
    },
  }),
);
