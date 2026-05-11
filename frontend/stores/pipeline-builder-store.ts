/**
 * Pipeline Builder Store — Manages pipeline list, creation, deletion,
 * and per-pipeline canvas state persistence.
 */

import { create } from "zustand";
import type {
  PipelineListItem,
  CreatePipelineFormData,
  PipelineTab,
  CanvasNode,
  CanvasConnection,
  RuntimeEnvironment,
} from "@/lib/pipeline-workspace/types";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelinesStore } from "@/stores/pipelines-store";

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Maps a pipeline's runtime value to the workspace RuntimeEnvironment type.
 * Pipeline items use "dataagentx" while the workspace store uses "dataagentx-runtime".
 */
export function mapPipelineRuntimeToEnvironment(
  runtime: PipelineListItem["runtime"] | undefined,
): RuntimeEnvironment {
  switch (runtime) {
    case "snowflake":
      return "snowflake";
    case "databricks":
      return "databricks";
    case "dataagentx":
    default:
      return "dataagentx-runtime";
  }
}

// ── Interfaces ──────────────────────────────────────────────────────────────

const DEFAULT_TAB: PipelineTab = {
  id: "tab-1",
  label: "Untitled Pipeline",
  pipelineId: null,
  pipelineType: "orchestration",
  isActive: true,
  isDirty: false,
};

interface PipelineBuilderState {
  pipelines: PipelineListItem[];
  currentPipelineId: string | null;
  loading: boolean;
  error: string | null;
  pipelineCanvasMap: Record<string, { nodes: CanvasNode[]; connections: CanvasConnection[] }>;
  tabs: PipelineTab[];
}

interface PipelineBuilderActions {
  loadPipelines: () => void;
  createPipeline: (data: CreatePipelineFormData) => string;
  deletePipeline: (id: string) => void;
  openPipeline: (id: string) => void;
  closePipeline: () => void;
  syncCanvasState: () => void;
  addTab: (data?: CreatePipelineFormData) => void;
  closeTab: (tabId: string) => void;
  switchTab: (tabId: string) => void;
  reorderTabs: (fromIndex: number, toIndex: number) => void;
  renameTab: (tabId: string, newName: string) => void;
  getTransformationPipelines: () => PipelineTab[];
}

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineBuilderStore = create<PipelineBuilderState & PipelineBuilderActions>(
  (set, get) => ({
    // ── Initial State ─────────────────────────────────────────────────────
    pipelines: [],
    currentPipelineId: null,
    loading: false,
    error: null,
    pipelineCanvasMap: {},
    tabs: [{ ...DEFAULT_TAB }],

    // ── Actions ───────────────────────────────────────────────────────────

    loadPipelines: () => {
      set({ loading: true });
      set({ pipelines: [], loading: false });
    },

    createPipeline: (data) => {
      const id = `pl-${Date.now()}`;
      const newPipeline: PipelineListItem = {
        id,
        name: data.name,
        project: data.project ?? "Default Project",
        type: data.type ?? "ELT",
        version: data.version ?? "1.0",
        environment: data.environment ?? "DEV",
        runtime: data.runtime,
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
        runtimeEnvironment: mapPipelineRuntimeToEnvironment(data.runtime),
      });

      // Persist to backend via the pipelines store (fire-and-forget)
      usePipelinesStore.getState().create({
        name: data.name,
        description: `Pipeline for ${data.name.toLowerCase().replace(/_/g, " ")}`,
        status: "draft",
        environment: data.environment ?? "DEV",
        schedule: null,
      } as Record<string, unknown>).catch(() => {
        // Backend persistence failed — pipeline remains in local state
        // User can retry via publish/save later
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

      // Backend deletion is handled by usePipelineListingStore.removePipeline()
      // which delegates to usePipelinesStore.remove(). This method only cleans
      // up local builder state (canvas map, tabs, etc.).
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
        runtimeEnvironment: mapPipelineRuntimeToEnvironment(pipeline?.runtime),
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

    // ── Tab Management Actions ────────────────────────────────────────────

    addTab: (data?: CreatePipelineFormData) => {
      const newTabId = `tab-${Date.now()}`;
      const newTab: PipelineTab = {
        id: newTabId,
        label: data?.name ?? "Untitled Pipeline",
        pipelineId: null,
        pipelineType: data?.pipelineType ?? "orchestration",
        isActive: true,
        isDirty: false,
      };

      // Default "Start" node for every new pipeline tab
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

      // Save current active tab's canvas state before switching
      const { tabs } = get();
      const currentTab = tabs.find((t) => t.isActive);
      if (currentTab) {
        const ws = useWorkspaceStore.getState();
        const canvasKey = currentTab.pipelineId || currentTab.id;
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [canvasKey]: { nodes: ws.nodes, connections: ws.connections },
          },
        }));
      }

      set((s) => ({
        tabs: [
          ...s.tabs.map((t) => ({ ...t, isActive: false })),
          newTab,
        ],
        pipelineCanvasMap: {
          ...s.pipelineCanvasMap,
          [newTabId]: { nodes: [startNode], connections: [] },
        },
      }));

      // Initialize workspace with Start node
      useWorkspaceStore.setState({
        nodes: [startNode],
        connections: [],
      });

      // Add corresponding folder in the file sync store
      const fileSyncState = useFileSyncStore.getState();
      if (fileSyncState.fileTree.name !== "") {
        fileSyncState.addPipelineFolder(newTabId, data?.name ?? "Untitled Pipeline");
        fileSyncState.updateReadme(
          [...get().tabs.map((t) => t.label)],
        );
      }
    },

    closeTab: (tabId) => {
      const { tabs } = get();

      if (tabs.length === 1) {
        // Closing the last tab — create a new default tab
        const newDefault: PipelineTab = {
          id: `tab-${Date.now()}`,
          label: "Untitled Pipeline",
          pipelineId: null,
          pipelineType: "orchestration",
          isActive: true,
          isDirty: false,
        };

        set((s) => {
          const closedTab = s.tabs[0];
          const canvasKey = closedTab.pipelineId || closedTab.id;
          const { [canvasKey]: _, ...restCanvasMap } = s.pipelineCanvasMap;
          return {
            tabs: [newDefault],
            pipelineCanvasMap: restCanvasMap,
          };
        });

        // Load empty canvas for the new default tab
        useWorkspaceStore.setState({
          nodes: [],
          connections: [],
          pipelineName: "Untitled Pipeline",
        });
        return;
      }

      const closedTabIndex = tabs.findIndex((t) => t.id === tabId);
      const closedTab = tabs[closedTabIndex];
      const remainingTabs = tabs.filter((t) => t.id !== tabId);

      // If the closed tab was active, activate the adjacent tab
      let updatedTabs = remainingTabs;
      if (closedTab.isActive) {
        // Prefer the tab to the right, fall back to the left
        const newActiveIndex = Math.min(closedTabIndex, remainingTabs.length - 1);
        updatedTabs = remainingTabs.map((t, i) => ({
          ...t,
          isActive: i === newActiveIndex,
        }));

        // Load the newly active tab's canvas state
        const newActiveTab = updatedTabs[newActiveIndex];
        const canvasKey = newActiveTab.pipelineId || newActiveTab.id;
        const canvasState = get().pipelineCanvasMap[canvasKey];

        useWorkspaceStore.setState({
          nodes: canvasState?.nodes ?? [],
          connections: canvasState?.connections ?? [],
          pipelineName: newActiveTab.label,
        });
      }

      // Remove closed tab's canvas state from the map
      const closedCanvasKey = closedTab.pipelineId || closedTab.id;
      set((s) => {
        const { [closedCanvasKey]: _, ...restCanvasMap } = s.pipelineCanvasMap;
        return {
          tabs: updatedTabs,
          pipelineCanvasMap: restCanvasMap,
        };
      });

      // Remove corresponding folder from file sync store
      const fileSyncState = useFileSyncStore.getState();
      if (fileSyncState.fileTree.name !== "") {
        fileSyncState.removePipelineFolder(tabId);
        fileSyncState.updateReadme(get().tabs.map((t) => t.label));
      }
    },

    switchTab: (tabId) => {
      const { tabs } = get();
      const currentTab = tabs.find((t) => t.isActive);
      const targetTab = tabs.find((t) => t.id === tabId);

      if (!targetTab || targetTab.isActive) return;

      // Save current active tab's canvas state
      if (currentTab) {
        const ws = useWorkspaceStore.getState();
        const canvasKey = currentTab.pipelineId || currentTab.id;
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [canvasKey]: { nodes: ws.nodes, connections: ws.connections },
          },
        }));
      }

      // Update active tab
      set((s) => ({
        tabs: s.tabs.map((t) => ({
          ...t,
          isActive: t.id === tabId,
        })),
      }));

      // Load target tab's canvas state
      const canvasKey = targetTab.pipelineId || targetTab.id;
      const canvasState = get().pipelineCanvasMap[canvasKey];

      useWorkspaceStore.setState({
        nodes: canvasState?.nodes ?? [],
        connections: canvasState?.connections ?? [],
      });
    },

    reorderTabs: (fromIndex, toIndex) => {
      set((s) => {
        const newTabs = [...s.tabs];
        const [movedTab] = newTabs.splice(fromIndex, 1);
        newTabs.splice(toIndex, 0, movedTab);
        return { tabs: newTabs };
      });
    },

    renameTab: (tabId, newName) => {
      // If newName is empty, revert to the previous label (no-op)
      if (!newName.trim()) return;

      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId ? { ...t, label: newName, isDirty: true } : t,
        ),
      }));

      // Sync folder name in file sync store
      const fileSyncState = useFileSyncStore.getState();
      if (fileSyncState.fileTree.name !== "") {
        fileSyncState.renamePipelineFolder(tabId, newName);
        fileSyncState.updateReadme(get().tabs.map((t) => t.label));
      }
    },

    getTransformationPipelines: () => {
      return get().tabs.filter((t) => t.pipelineType === "transformation");
    },
  }),
);
