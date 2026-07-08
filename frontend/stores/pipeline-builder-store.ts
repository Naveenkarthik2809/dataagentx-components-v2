/**
 * Pipeline Builder Store — Manages pipeline list, creation, deletion,
 * and per-pipeline canvas state persistence.
 *
 * API-First Architecture:
 *   All pipeline CRUD operations flow through the backend API first.
 *   No pipeline exists only in local state — all pipelines are API-backed.
 *
 *   User Action → Store Action → API Call → API Response → Local State Update → UI
 *
 * Requirements: Design — Components 21, 22, 23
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
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import { useSystemRuntimesStore } from "@/stores/system-runtimes-store";
import { apiClient } from "@/lib/api/client";

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Resolves RuntimeEnvironment by looking up systemRuntimeId in the system-runtimes-store.
 * Priority: pipeline.systemRuntimeId → project.default_runtime_id → pipeline.runtime → default
 *
 * The backend does not return a `runtime` type field on pipelines — only systemRuntimeId.
 * The project's default_runtime_id is the primary source of truth for the runtime.
 */
function resolveRuntimeEnvironment(
  systemRuntimeId: string | undefined | null,
  projectDefaultRuntimeId?: string | null,
  pipelineRuntime?: string,
): RuntimeEnvironment {
  const runtimes = useSystemRuntimesStore.getState().runtimes;
  // Try pipeline's own systemRuntimeId first, then project's default
  const runtimeId = systemRuntimeId ?? projectDefaultRuntimeId;
  if (runtimeId) {
    const runtime = runtimes.find((r) => r.id === runtimeId);
    if (runtime?.runtimeType) {
      return mapPipelineRuntimeToEnvironment(runtime.runtimeType as PipelineListItem["runtime"]);
    }
  }
  return mapPipelineRuntimeToEnvironment(pipelineRuntime as PipelineListItem["runtime"]);
}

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

/**
 * Debounce utility — returns a debounced version of the given function.
 */
function debounce<T extends (...args: never[]) => unknown>(
  fn: T,
  delayMs: number,
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      fn(...args);
      timer = null;
    }, delayMs);
  };
}

/**
 * Default "Start" node for every new pipeline.
 */
function createStartNode(): CanvasNode {
  return {
    id: "node-start",
    type: "start",
    label: "Start",
    position: { x: 100, y: 200 },
    width: 180,
    height: 48,
    selected: false,
    config: { nodeMode: "output-only" },
  };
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
  createPipeline: (data: CreatePipelineFormData) => Promise<string | null>;
  deletePipeline: (id: string) => Promise<void>;
  openPipeline: (id: string) => Promise<void>;
  openProject: (projectId: string) => Promise<void>;
  saveAllProgress: () => Promise<void>;
  renamePipeline: (id: string, newName: string) => void;
  closePipeline: () => void;
  syncCanvasState: () => void;
  addTab: (data?: CreatePipelineFormData) => void;
  closeTab: (tabId: string) => void;
  switchTab: (tabId: string) => void;
  reorderTabs: (fromIndex: number, toIndex: number) => void;
  renameTab: (tabId: string, newName: string) => void;
  getTransformationPipelines: () => PipelineTab[];
}

// ── Debounced rename handler (module-level to persist across renders) ────────

const debouncedRenameApi = debounce((id: string, name: string) => {
  usePipelinesStore.getState().update(id, { name });
}, 1000);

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

    /**
     * Create a pipeline — API-first.
     * Calls POST /pipelines first, then updates local state with backend-assigned UUID.
     * Returns the backend-assigned pipeline ID on success, or null on failure.
     */
    createPipeline: async (data) => {
      set({ loading: true, error: null });

      const isTransformation = data.pipelineType === "transformation";
      const initialNodes = isTransformation ? [] : [createStartNode()];

      // Build the initial draft to persist with the pipeline
      const initialDraft = {
        id: `draft-${Date.now()}`,
        name: "Initial Draft",
        nodes: initialNodes,
        connections: [],
        savedAt: new Date().toISOString(),
        nodeCount: initialNodes.length,
        connectionCount: 0,
        status: "draft" as const,
      };

      try {
        // Call backend API first — pipeline must be API-backed
        const pipelinesStore = usePipelinesStore.getState();
        await pipelinesStore.create({
          name: data.name,
          description: `Pipeline for ${data.name.toLowerCase().replace(/_/g, " ")}`,
          status: "DRAFT",
          environment: data.environment ?? "DEV",
          pipelineType: data.pipelineType ?? "orchestration",
          ...(data.pipelineProjectId ? { pipelineProjectId: data.pipelineProjectId } : {}),
          ...(data.systemRuntimeId ? { systemRuntimeId: data.systemRuntimeId } : {}),
          drafts: [initialDraft],
          schedule: null,
        });

        // After successful API call, the pipelines-store has the new pipeline
        // with the backend-assigned UUID. Find it by name (most recent).
        const updatedPipelinesStore = usePipelinesStore.getState();
        const createdPipeline = updatedPipelinesStore.data
          .filter((p) => p.name === data.name)
          .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
          [0];

        if (!createdPipeline) {
          set({ loading: false, error: "Pipeline created but could not be found in store" });
          return null;
        }

        const id = createdPipeline.id;

        // Build local PipelineListItem from the backend response
        const newPipelineListItem: PipelineListItem = {
          id,
          name: createdPipeline.name,
          status: createdPipeline.status ?? "DRAFT",
          environment: createdPipeline.environment ?? "DEV",
          pipelineType: createdPipeline.pipelineType ?? "orchestration",
          pipelineProjectId: createdPipeline.pipelineProjectId,
          systemRuntimeId: createdPipeline.systemRuntimeId,
          lastUpdated: "Just now",
          nodeCount: initialNodes.length,
          connectionCount: 0,
          runtime: data.runtime,
        };

        set((s) => ({
          pipelines: [...s.pipelines, newPipelineListItem],
          currentPipelineId: id,
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [id]: { nodes: initialNodes, connections: [] },
          },
          // Replace all tabs: remove empty/unsaved tabs, add the new pipeline tab as active
          tabs: [
            ...s.tabs.filter((t) => t.pipelineId !== null).map((t) => ({ ...t, isActive: false })),
            {
              id: `tab-${id}`,
              label: data.name,
              pipelineId: id,
              pipelineType: data.pipelineType ?? "orchestration",
              isActive: true,
              isDirty: false,
            },
          ],
          loading: false,
        }));

        // Load canvas and set pipeline name in workspace store
        useWorkspaceStore.setState({
          nodes: initialNodes,
          connections: [],
          pipelineName: data.name,
          runtimeEnvironment: mapPipelineRuntimeToEnvironment(data.runtime),
        });

        return id;
      } catch (e) {
        const errorMessage = e instanceof Error ? e.message : "Failed to create pipeline";
        set({ loading: false, error: errorMessage });
        return null;
      }
    },

    /**
     * Delete a pipeline — API-first.
     * Calls DELETE /pipelines/{id} first, then removes from local state on success.
     */
    deletePipeline: async (id) => {
      set({ loading: true, error: null });

      try {
        // Call backend API first
        await usePipelinesStore.getState().remove(id);

        // On success, remove from local state
        set((s) => {
          const { [id]: _, ...restCanvasMap } = s.pipelineCanvasMap;
          return {
            pipelines: s.pipelines.filter((p) => p.id !== id),
            currentPipelineId: s.currentPipelineId === id ? null : s.currentPipelineId,
            pipelineCanvasMap: restCanvasMap,
            loading: false,
          };
        });
      } catch (e) {
        const errorMessage = e instanceof Error ? e.message : "Failed to delete pipeline";
        set({ loading: false, error: errorMessage });
      }
    },

    /**
     * Open a pipeline — API-first.
     * Fetches from GET /pipelines/{id}, restores canvas from drafts, loads components.
     * If the pipeline belongs to a project, loads all project pipelines as tabs.
     */
    openPipeline: async (id) => {
      const { currentPipelineId } = get();

      // Pre-load system runtimes so resolveRuntimeEnvironment can look up the runtime type
      const runtimesStore = useSystemRuntimesStore.getState();
      if (runtimesStore.runtimes.length === 0) {
        await runtimesStore.fetchRuntimes();
      }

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

      set({ loading: true, error: null });

      try {
        // Fetch pipeline from backend API
        const pipeline = await usePipelinesStore.getState().fetchById(id);

        if (!pipeline) {
          // Pipeline not found — clear stale state
          set({ loading: false, error: null, currentPipelineId: null, pipelines: [], tabs: [], pipelineCanvasMap: {} });
          return;
        }

        // If pipeline belongs to a project, delegate to openProject for full isolation
        if (pipeline.pipelineProjectId) {
          set({ loading: false });
          await get().openProject(pipeline.pipelineProjectId);
          // After openProject loads all tabs, switch to the requested pipeline
          const { tabs } = get();
          const targetTab = tabs.find((t) => t.pipelineId === id);
          if (targetTab) {
            get().switchTab(targetTab.id);
          }
          return;
        }

        // No project context — single pipeline mode
        set({ currentPipelineId: id });

        // Restore canvas: try per-user branch draft first, fall back to legacy drafts
        let nodes: CanvasNode[] = [];
        let connections: CanvasConnection[] = [];

        try {
          const { usePipelineGitStore } = await import("@/stores/pipeline-git-store");
          const gitConfig = usePipelineGitStore.getState().config;
          const branch = gitConfig?.pipelineId === id
            ? (gitConfig.currentBranch || "main")
            : "main";
          const branchDraft = await usePipelineGitStore.getState().getBranchDraft(id, branch);
          if (branchDraft && branchDraft.nodes && branchDraft.nodes.length > 0) {
            nodes = branchDraft.nodes;
            connections = branchDraft.edges ?? branchDraft.connections ?? [];
          }
        } catch {
          // Branch draft fetch failed — fall through to legacy
        }

        // Fallback to legacy drafts array if no branch draft found
        if (nodes.length === 0 && pipeline.drafts && pipeline.drafts.length > 0) {
          const latestDraft = pipeline.drafts[pipeline.drafts.length - 1];
          nodes = latestDraft.nodes ?? [];
          const rawConns = latestDraft.connections ?? [];
          connections = rawConns.filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);
        }

        // Update local canvas map
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [id]: { nodes, connections },
          },
        }));

        // Update or add to local pipelines list
        const pipelineListItem: PipelineListItem = {
          id: pipeline.id,
          name: pipeline.name,
          status: pipeline.status ?? "DRAFT",
          environment: pipeline.environment ?? "DEV",
          pipelineType: pipeline.pipelineType ?? "orchestration",
          pipelineProjectId: pipeline.pipelineProjectId,
          systemRuntimeId: pipeline.systemRuntimeId,
          lastUpdated: pipeline.lastRunAt ?? "Never",
          nodeCount: nodes.length,
          connectionCount: connections.length,
          runtime: pipeline.runtime,
        };

        set((s) => {
          const existingIndex = s.pipelines.findIndex((p) => p.id === id);
          const updatedPipelines = existingIndex >= 0
            ? s.pipelines.map((p) => (p.id === id ? pipelineListItem : p))
            : [...s.pipelines, pipelineListItem];
          return {
            pipelines: updatedPipelines,
            tabs: [{
              id: `tab-${id}`,
              label: pipeline.name,
              pipelineId: id,
              pipelineType: pipeline.pipelineType ?? "orchestration",
              isActive: true,
              isDirty: false,
            }],
          };
        });

        // Restore workspace store with canvas state
        // Resolve runtime: pipeline.systemRuntimeId → project.default_runtime_id → fallback
        const pipelineProject = pipeline.pipelineProjectId
          ? usePipelineProjectsStore.getState().data.find((p) => p.id === pipeline.pipelineProjectId)
          : null;

        // If pipeline is missing systemRuntimeId, inherit from project or sibling pipeline
        let effectiveRuntimeId = pipeline.systemRuntimeId;
        if (!effectiveRuntimeId && pipelineProject?.default_runtime_id) {
          effectiveRuntimeId = pipelineProject.default_runtime_id;
          // Persist the inherited runtime to the pipeline so future loads have it
          usePipelinesStore.getState().update(id, { systemRuntimeId: effectiveRuntimeId });
          // Update local pipelines list
          set((s) => ({
            pipelines: s.pipelines.map((p) =>
              p.id === id ? { ...p, systemRuntimeId: effectiveRuntimeId } : p
            ),
          }));
        }
        if (!effectiveRuntimeId && pipeline.pipelineProjectId) {
          // Fallback: find a sibling pipeline with a runtime
          const sibling = usePipelinesStore.getState().data.find(
            (p) => p.pipelineProjectId === pipeline.pipelineProjectId && p.systemRuntimeId
          );
          if (sibling?.systemRuntimeId) {
            effectiveRuntimeId = sibling.systemRuntimeId;
            usePipelinesStore.getState().update(id, { systemRuntimeId: effectiveRuntimeId });
            set((s) => ({
              pipelines: s.pipelines.map((p) =>
                p.id === id ? { ...p, systemRuntimeId: effectiveRuntimeId } : p
              ),
            }));
          }
        }

        useWorkspaceStore.setState({
          nodes,
          connections,
          pipelineName: pipeline.name,
          projectName: "",
          projectId: null,
          runtimeEnvironment: resolveRuntimeEnvironment(
            pipeline.systemRuntimeId,
            pipelineProject?.default_runtime_id,
            pipeline.runtime,
          ),
        });

        // Load components from backend
        usePipelineComponentsStore.getState().setActivePipeline(id);
        await usePipelineComponentsStore.getState().loadFromBackend(id);

        // After components are loaded, update the file tree for nodes with user-modified code
        const loadedComponents = usePipelineComponentsStore.getState().componentsMap[id] ?? {};
        const activeTab = get().tabs.find((t) => t.isActive);
        if (activeTab) {
          const fileSyncState = useFileSyncStore.getState();
          const selectedCodeLanguage = useWorkspaceStore.getState().selectedCodeLanguage;
          for (const [nodeId, compData] of Object.entries(loadedComponents)) {
            if (compData.codeModified && compData.code) {
              const userCode = compData.code;
              const languages = { sql: userCode, python: userCode, yaml: "", json: "", snowsql: userCode };
              fileSyncState.updateNodeFileContent(activeTab.id, nodeId, languages[selectedCodeLanguage], languages);
            }
          }
        }

        set({ loading: false });
      } catch (e) {
        const errorMessage = e instanceof Error ? e.message : "Failed to open pipeline";
        set({ loading: false, error: errorMessage });
      }
    },

    /**
     * Open a pipeline project — loads all pipelines in the project as tabs.
     * Fetches pipelines filtered by pipeline_project_id, creates a tab for each,
     * and activates the first one.
     */
    openProject: async (projectId) => {
      set({ loading: true, error: null });

      try {
        // Fetch the project directly by ID to get its name and config (always fresh)
        let projectName = "Pipeline Project";
        let projectDefaultRuntimeId: string | undefined = undefined;
        try {
          const projectRes = await apiClient.get<any>(`/pipeline-projects/${projectId}`);
          if (projectRes.success && projectRes.data) {
            projectName = projectRes.data.name || projectName;
            projectDefaultRuntimeId = projectRes.data.default_runtime_id ?? projectRes.data.defaultRuntimeId ?? undefined;
          }
        } catch {
          // Fallback — try from store cache
          const projectsStore = usePipelineProjectsStore.getState();
          const cachedProject = projectsStore.data.find((p) => p.id === projectId);
          if (cachedProject) {
            projectName = cachedProject.name;
            projectDefaultRuntimeId = (cachedProject as any).default_runtime_id ?? undefined;
          }
        }

        // Fetch pipelines scoped to this project (stored in projectPipelines[projectId])
        const pipelinesStore = usePipelinesStore.getState();
        const projectPipelines = await pipelinesStore.fetchByProject(projectId);

        if (projectPipelines.length === 0) {
          // Clear all previous state — new project has no pipelines yet
          // Don't create a default tab — user must explicitly create a pipeline
          set({
            loading: false,
            error: null,
            currentPipelineId: null,
            pipelines: [],
            tabs: [],
            pipelineCanvasMap: {},
          });

          // Reset workspace to empty state with project context
          useWorkspaceStore.setState({
            nodes: [],
            connections: [],
            pipelineName: "",
            projectName,
            projectId,
          });

          // Fetch cloud credentials for this project even if no pipelines yet
          try {
            const { useCloudCredentialsStore } = await import("@/stores/cloud-credentials-store");
            useCloudCredentialsStore.getState().fetchCredentials(projectId);
          } catch {
            // Non-critical
          }
          return;
        }

        // Use the data from fetchByProject directly — no need to fetch each pipeline individually
        // fetchByProject already returns full pipeline data including drafts
        const validPipelines = projectPipelines;

        if (validPipelines.length === 0) {
          set({ loading: false, error: null, currentPipelineId: null });
          return;
        }

        // Build tabs, canvas map, and pipeline list items for all pipelines
        const newTabs: PipelineTab[] = [];
        const newCanvasMap: Record<string, { nodes: CanvasNode[]; connections: CanvasConnection[] }> = {};
        const newPipelineListItems: PipelineListItem[] = [];

        for (let i = 0; i < validPipelines.length; i++) {
          const pipeline = validPipelines[i]!;

          // Extract canvas state from latest draft
          let nodes: CanvasNode[] = [];
          let connections: CanvasConnection[] = [];
          if (pipeline.drafts && pipeline.drafts.length > 0) {
            const latestDraft = pipeline.drafts[pipeline.drafts.length - 1];
            nodes = latestDraft.nodes ?? [];
            const rawConns = latestDraft.connections ?? [];
            connections = rawConns.filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);
          }

          // If no nodes from Git or DB, create default Start node for orchestration pipelines
          if (nodes.length === 0 && (pipeline.pipelineType ?? "orchestration") === "orchestration") {
            nodes = [createStartNode()];
          }

          // Create tab — first one is active
          newTabs.push({
            id: `tab-${pipeline.id}`,
            label: pipeline.name,
            pipelineId: pipeline.id,
            pipelineType: pipeline.pipelineType ?? "orchestration",
            isActive: i === 0,
            isDirty: false,
          });

          // Store canvas state
          newCanvasMap[pipeline.id] = { nodes, connections };

          // Build list item
          newPipelineListItems.push({
            id: pipeline.id,
            name: pipeline.name,
            status: pipeline.status ?? "DRAFT",
            environment: pipeline.environment ?? "DEV",
            pipelineType: pipeline.pipelineType ?? "orchestration",
            pipelineProjectId: pipeline.pipelineProjectId,
            systemRuntimeId: pipeline.systemRuntimeId,
            lastUpdated: pipeline.lastRunAt ?? "Never",
            nodeCount: nodes.length,
            connectionCount: connections.length,
            runtime: pipeline.runtime,
          });
        }

        // Set the first pipeline as active
        const firstPipeline = validPipelines[0]!;
        const firstNodes = newCanvasMap[firstPipeline.id]?.nodes ?? [];
        const firstConnections = newCanvasMap[firstPipeline.id]?.connections ?? [];

        set({
          tabs: newTabs,
          pipelines: newPipelineListItems,
          pipelineCanvasMap: newCanvasMap,
          currentPipelineId: firstPipeline.id,
          loading: false,
        });

        // Load the first pipeline's canvas into the workspace
        useWorkspaceStore.setState({
          nodes: firstNodes,
          connections: firstConnections,
          pipelineName: firstPipeline.name,
          projectName,
          projectId,
          runtimeEnvironment: resolveRuntimeEnvironment(
            firstPipeline.systemRuntimeId,
            projectDefaultRuntimeId,
            firstPipeline.runtime,
          ),
        });

        // Load components ONLY for the first (active) pipeline
        usePipelineComponentsStore.getState().setActivePipeline(firstPipeline.id);
        await usePipelineComponentsStore.getState().loadFromBackend(firstPipeline.id);

        // After components are loaded, update the file tree for nodes with user-modified code
        const loadedComponents = usePipelineComponentsStore.getState().componentsMap[firstPipeline.id] ?? {};
        const activeTab = get().tabs.find((t) => t.isActive);
        if (activeTab) {
          const fileSyncState = useFileSyncStore.getState();
          const selectedCodeLanguage = useWorkspaceStore.getState().selectedCodeLanguage;
          for (const [nodeId, compData] of Object.entries(loadedComponents)) {
            if (compData.codeModified && compData.code) {
              const userCode = compData.code;
              const languages = { sql: userCode, python: userCode, yaml: "", json: "", snowsql: userCode };
              fileSyncState.updateNodeFileContent(activeTab.id, nodeId, languages[selectedCodeLanguage], languages);
            }
          }
        }

        // Fetch cloud credentials for this project
        try {
          const { useCloudCredentialsStore } = await import("@/stores/cloud-credentials-store");
          useCloudCredentialsStore.getState().fetchCredentials(projectId);
        } catch {
          // Non-critical — credentials will be fetched on demand
        }
      } catch (e) {
        const errorMessage = e instanceof Error ? e.message : "Failed to open project";
        set({ loading: false, error: errorMessage });
      }
    },

    /**
     * Save all progress — persists drafts and components for ALL open pipelines.
     * Should be called before navigating away from the canvas.
     *
     * For each pipeline tab:
     *   - If it has a backend ID: saves the canvas state as the latest draft
     *   - If it has NO backend ID (new/local-only): creates the pipeline on the backend first
     * Then syncs all accumulated components.
     */
    saveAllProgress: async () => {
      const { tabs, currentPipelineId } = get();

      // First, capture the current active tab's canvas state
      if (currentPipelineId) {
        const ws = useWorkspaceStore.getState();
        set((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [currentPipelineId]: { nodes: ws.nodes, connections: ws.connections },
          },
        }));
      } else {
        // If no currentPipelineId, the active tab might be a new unsaved tab
        const activeTab = tabs.find((t) => t.isActive);
        if (activeTab && !activeTab.pipelineId) {
          const ws = useWorkspaceStore.getState();
          set((s) => ({
            pipelineCanvasMap: {
              ...s.pipelineCanvasMap,
              [activeTab.id]: { nodes: ws.nodes, connections: ws.connections },
            },
          }));
        }
      }

      const updatedCanvasMap = get().pipelineCanvasMap;
      const pipelinesStore = usePipelinesStore.getState();
      const savePromises: Promise<void>[] = [];

      // Get the current project context for creating new pipelines
      const { projectId } = useWorkspaceStore.getState();

      for (const tab of tabs) {
        const canvasKey = tab.pipelineId || tab.id;
        const canvasState = updatedCanvasMap[canvasKey];

        if (tab.pipelineId) {
          // ── Existing pipeline — save per-user branch draft ──────────────
          if (!canvasState) continue;

          const pipelineId = tab.pipelineId;
          savePromises.push(
            (async () => {
              try {
                const { usePipelineGitStore } = await import("@/stores/pipeline-git-store");
                // Resolve current branch from git store (defaults to "main")
                const gitConfig = usePipelineGitStore.getState().config;
                const branch = gitConfig?.pipelineId === pipelineId
                  ? (gitConfig.currentBranch || "main")
                  : "main";

                await usePipelineGitStore.getState().saveBranchDraft(
                  pipelineId,
                  branch,
                  canvasState.nodes,
                  canvasState.connections,
                );
              } catch {
                // Fallback to legacy saveDrafts if branch-draft fails
                const draft = {
                  id: `draft-${Date.now()}-${pipelineId.slice(0, 8)}`,
                  name: "Auto-save",
                  nodes: canvasState.nodes,
                  connections: canvasState.connections,
                  savedAt: new Date().toISOString(),
                  nodeCount: canvasState.nodes.length,
                  connectionCount: canvasState.connections.length,
                  status: "draft" as const,
                };
                await pipelinesStore.saveDrafts(pipelineId, [draft]);
              }
            })(),
          );
        } else {
          // ── New local-only tab — create pipeline on backend ──────────────
          const nodes = canvasState?.nodes ?? [];
          const connections = canvasState?.connections ?? [];

          const initialDraft = {
            id: `draft-${Date.now()}-${tab.id.slice(0, 8)}`,
            name: "Initial Draft",
            nodes,
            connections,
            savedAt: new Date().toISOString(),
            nodeCount: nodes.length,
            connectionCount: connections.length,
            status: "draft" as const,
          };

          savePromises.push(
            (async () => {
              try {
                // Inherit systemRuntimeId from the project's default runtime
                let inheritedRuntimeId: string | undefined;
                if (projectId) {
                  const project = usePipelineProjectsStore.getState().data.find((p) => p.id === projectId);
                  inheritedRuntimeId = project?.default_runtime_id ?? undefined;
                }
                // Also try to inherit from the first existing pipeline in the same project
                if (!inheritedRuntimeId && projectId) {
                  const siblingPipeline = pipelinesStore.data.find(
                    (p) => p.pipelineProjectId === projectId && p.systemRuntimeId
                  );
                  inheritedRuntimeId = siblingPipeline?.systemRuntimeId ?? undefined;
                }

                await pipelinesStore.create({
                  name: tab.label,
                  description: `Pipeline for ${tab.label.toLowerCase()}`,
                  status: "DRAFT",
                  environment: "DEV",
                  pipelineType: tab.pipelineType,
                  pipelineProjectId: projectId ?? undefined,
                  systemRuntimeId: inheritedRuntimeId,
                  drafts: [initialDraft],
                  schedule: null,
                });

                // Find the newly created pipeline and link it to the tab
                const updatedStore = usePipelinesStore.getState();
                const created = updatedStore.data
                  .filter((p) => p.name === tab.label)
                  .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];

                if (created) {
                  // Update the tab with the backend-assigned pipeline ID
                  set((s) => ({
                    tabs: s.tabs.map((t) =>
                      t.id === tab.id ? { ...t, pipelineId: created.id, isDirty: false } : t
                    ),
                    pipelineCanvasMap: {
                      ...s.pipelineCanvasMap,
                      [created.id]: { nodes, connections },
                    },
                  }));
                }
              } catch {
                // Silently fail — user can retry
              }
            })(),
          );
        }
      }

      // Auto-generate component records for source-table nodes from canvas config
      const componentsStore = usePipelineComponentsStore.getState();

      // Collect all pipeline IDs to process (tabs + current pipeline)
      const pipelineIdsToProcess = new Set<string>();
      for (const tab of tabs) {
        if (tab.pipelineId) pipelineIdsToProcess.add(tab.pipelineId);
      }
      if (currentPipelineId) pipelineIdsToProcess.add(currentPipelineId);

      for (const pipelineId of pipelineIdsToProcess) {
        const canvasState = updatedCanvasMap[pipelineId];
        if (!canvasState) continue;

        for (const node of canvasState.nodes) {
          if (node.type === "start") continue;

          const isSourceNode = node.type === "source-table" || node.type === "source";

          if (isSourceNode && (node.config.wizardCompleted || node.config.configComplete || (node.config as Record<string, unknown>).connectionId)) {
            // Build the config that SourceNodeExecutor expects
            const cfg = node.config as Record<string, unknown>;
            const targetDb = (cfg.targetDatabase as string) ?? "";
            const targetSch = (node.config.targetSchema as string) ?? "";
            const targetTbl = (cfg.targetTable as string) ?? "";
            const targetFqn = targetDb && targetSch && targetTbl
              ? `${targetDb}.${targetSch}.${targetTbl}`
              : targetTbl;

            // Resolve source table name from config.table or selectedTables
            let sourceTableName = (node.config.table as string) ?? "";
            let sourceSchemaName = (node.config.schema as string) ?? "public";
            if (!sourceTableName) {
              // selectedTables format is ["schema.table_name"]
              const selectedTables = (node.config.selectedTables as string[]) ?? [];
              if (selectedTables.length > 0) {
                const parts = selectedTables[0].split(".");
                if (parts.length === 2) {
                  sourceSchemaName = parts[0];
                  sourceTableName = parts[1];
                } else {
                  sourceTableName = selectedTables[0];
                }
              }
            }

            const sourceConfig: Record<string, unknown> = {
              connection_id: cfg.connectionId ?? "",
              schema_name: sourceSchemaName,
              table_name: sourceTableName,
              target_table: targetFqn,
              batch_size: 1000000,
              file_format: "parquet",
              max_retries: 3,
              column_mappings: cfg.columnMappings ?? [],
              // Node label — kept in sync so Temporal logs show the current name
              node_label: node.label,
              // Configure step fields — included so they reach the backend even if the
              // draft node config is stale
              mode: cfg.mode ?? "basic",
              load_type: cfg.loadType ?? "full_load",
              data_selection: cfg.dataSelection ?? "",
              data_source_filter: cfg.dataSourceFilter ?? "",
              combine_filters: cfg.combineFilters ?? "and",
              row_limit: String(cfg.rowLimit ?? ""),
              sql_query: cfg.sqlQuery ?? "",
            };

            componentsStore.setComponent(
              node.id,
              {
                code: null,
                language: "sql",
                config: sourceConfig,
                nodeTimeoutMs: null,
              },
              pipelineId,
            );
          } else if (!isSourceNode) {
            // For non-source nodes, generate SQL code if not already set
            const existing = componentsStore.getActiveComponents()[node.id];
            if (!existing || !existing.code) {
              try {
                const { generateCode } = await import("@/lib/pipeline-workspace/config-code-engine");
                const result = generateCode(node, "sql");
                componentsStore.setComponent(
                  node.id,
                  {
                    code: result.code,
                    language: "sql",
                    config: node.config as Record<string, unknown>,
                    nodeTimeoutMs: null,
                  },
                  pipelineId,
                );
              } catch {
                // Code generation failed — skip
              }
            }
          }
        }
      }

      // Save all components — force sync for the current pipeline
      const componentsStoreForSync = usePipelineComponentsStore.getState();
      const allPipelineIds = new Set<string>();
      for (const tab of tabs) {
        if (tab.pipelineId) allPipelineIds.add(tab.pipelineId);
      }
      // Also include the current pipeline (may not be in tabs)
      if (currentPipelineId) allPipelineIds.add(currentPipelineId);

      for (const pipelineId of allPipelineIds) {
        if (componentsStoreForSync.componentsMap[pipelineId]) {
          savePromises.push(
            componentsStoreForSync.syncToBackend(pipelineId),
          );
        }
      }

      await Promise.allSettled(savePromises);
    },

    /**
     * Rename a pipeline — optimistic local update + debounced API call.
     * Updates local state immediately, then calls PUT /pipelines/{id} { name } debounced.
     */
    renamePipeline: (id, newName) => {
      if (!newName.trim()) return;

      // Optimistic local update
      set((s) => ({
        pipelines: s.pipelines.map((p) =>
          p.id === id ? { ...p, name: newName } : p,
        ),
      }));

      // Update workspace store if this is the current pipeline
      const { currentPipelineId } = get();
      if (currentPipelineId === id) {
        useWorkspaceStore.setState({ pipelineName: newName });
      }

      // Also update the tab label if there's a matching tab
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.pipelineId === id ? { ...t, label: newName, isDirty: true } : t,
        ),
      }));

      // Debounced API call
      debouncedRenameApi(id, newName);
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

      const isTransformTab = (data?.pipelineType ?? "orchestration") === "transformation";
      const tabInitialNodes = isTransformTab ? [] : [createStartNode()];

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
          [newTabId]: { nodes: tabInitialNodes, connections: [] },
        },
      }));

      useWorkspaceStore.setState({
        nodes: tabInitialNodes,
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

      // Update active tab and current pipeline ID
      set((s) => ({
        tabs: s.tabs.map((t) => ({
          ...t,
          isActive: t.id === tabId,
        })),
        currentPipelineId: targetTab.pipelineId,
      }));

      // Switch active pipeline in the components store and load if not cached
      if (targetTab.pipelineId) {
        const componentsStore = usePipelineComponentsStore.getState();
        componentsStore.setActivePipeline(targetTab.pipelineId);
        // Only fetch from backend if components aren't already cached for this pipeline
        if (!componentsStore.componentsMap[targetTab.pipelineId]) {
          componentsStore.loadFromBackend(targetTab.pipelineId).then(() => {
            // After components are loaded, update file tree for nodes with user-modified code
            const loaded = usePipelineComponentsStore.getState().componentsMap[targetTab.pipelineId!] ?? {};
            const fileSyncState = useFileSyncStore.getState();
            const selectedCodeLanguage = useWorkspaceStore.getState().selectedCodeLanguage;
            for (const [nodeId, compData] of Object.entries(loaded)) {
              if (compData.codeModified && compData.code) {
                const userCode = compData.code;
                const languages = { sql: userCode, python: userCode, yaml: "", json: "", snowsql: userCode };
                fileSyncState.updateNodeFileContent(tabId, nodeId, languages[selectedCodeLanguage], languages);
              }
            }
          });
        } else {
          // Components already cached — still need to update file tree for modified nodes
          const loaded = componentsStore.componentsMap[targetTab.pipelineId] ?? {};
          const fileSyncState = useFileSyncStore.getState();
          const selectedCodeLanguage = useWorkspaceStore.getState().selectedCodeLanguage;
          for (const [nodeId, compData] of Object.entries(loaded)) {
            if (compData.codeModified && compData.code) {
              const userCode = compData.code;
              const languages = { sql: userCode, python: userCode, yaml: "", json: "", snowsql: userCode };
              fileSyncState.updateNodeFileContent(tabId, nodeId, languages[selectedCodeLanguage], languages);
            }
          }
        }
      }

      // Load target tab's canvas state + resolve correct runtime for the new pipeline
      const canvasKey = targetTab.pipelineId || targetTab.id;
      let canvasState = get().pipelineCanvasMap[canvasKey];

      // If no canvas data cached (e.g., pipeline was just created via pull), fetch from backend
      if ((!canvasState || (!canvasState.nodes?.length && !canvasState.connections?.length)) && targetTab.pipelineId) {
        (async () => {
          try {
            const { apiClient: api } = await import("@/lib/api/client");
            const pRes = await api.get<any>(`/pipelines/${targetTab.pipelineId}`);
            if (pRes.success && pRes.data && pRes.data.drafts?.length > 0) {
              const latestDraft = pRes.data.drafts[pRes.data.drafts.length - 1];
              const freshNodes = latestDraft.nodes ?? [];
              const freshConns = ((latestDraft.connections ?? []) as any[]).map((c: any) => ({
                id: String(c.id ?? ""),
                sourceNodeId: String(c.source_node ?? c.sourceNodeId ?? c.source_node_id ?? ""),
                targetNodeId: String(c.target_node ?? c.targetNodeId ?? c.target_node_id ?? ""),
                sourceHandle: String(c.source_handle ?? c.sourceHandle ?? "right"),
                targetHandle: String(c.target_handle ?? c.targetHandle ?? "left"),
              }));
              // Update canvas map and workspace
              set((s) => ({
                pipelineCanvasMap: {
                  ...s.pipelineCanvasMap,
                  [canvasKey]: { nodes: freshNodes, connections: freshConns },
                },
              }));
              useWorkspaceStore.setState({ nodes: freshNodes, connections: freshConns });
            }
          } catch {
            // Non-critical
          }
        })();
      }

      const targetPipeline = get().pipelines.find((p) => p.id === targetTab.pipelineId);
      const targetProject = targetPipeline?.pipelineProjectId
        ? usePipelineProjectsStore.getState().data.find((p) => p.id === targetPipeline.pipelineProjectId)
        : null;

      useWorkspaceStore.setState({
        nodes: canvasState?.nodes ?? [],
        connections: canvasState?.connections ?? [],
        pipelineName: targetTab.label,
        runtimeEnvironment: resolveRuntimeEnvironment(
          targetPipeline?.systemRuntimeId,
          targetProject?.default_runtime_id,
          targetPipeline?.runtime,
        ),
        // Close sidebar and deselect everything when switching tabs
        selectedNodeIds: new Set<string>(),
        configSidebarOpen: false,
        inspectorOpen: false,
        inspectorNodeId: null,
        sidebarOpen: false,
        filterBuilderOpen: false,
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

      const { tabs } = get();
      const tab = tabs.find((t) => t.id === tabId);

      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId ? { ...t, label: newName, isDirty: true } : t,
        ),
      }));

      // If the tab is linked to a pipeline, also rename the pipeline via API
      if (tab?.pipelineId) {
        get().renamePipeline(tab.pipelineId, newName);
      }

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
