/**
 * Pipeline Git Store — Manages pipeline-scoped Git operations state.
 *
 * Provides actions for branch management, commit/push/pull, diff viewing,
 * conflict resolution, and pipeline creation/import flows.
 *
 * All operations call the /pipeline-git/* backend endpoints which resolve
 * the pipeline's configured Git credentials.
 *
 * Enforces mutual exclusion: only one Git operation can run at a time.
 *
 * Data flow:
 *   UI → this store → apiClient → /pipeline-git/* → GitSyncService → Git Provider
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { toast } from "sonner";

// ── Types ───────────────────────────────────────────────────────────────────

export interface PipelineGitConfig {
  pipelineId: string;
  provider: string;
  repoOwner: string;
  repoName: string;
  currentBranch: string;
  defaultBranch: string;
}

export interface BranchInfo {
  name: string;
  lastCommitSha: string;
  ahead: number;
  behind: number;
}

export interface DiffFile {
  path: string;
  status: "added" | "modified" | "deleted";
  additions: number;
  deletions: number;
  patch: string;
}

export interface DiffResult {
  files: DiffFile[];
  baseRef: string;
  headRef: string;
}

export interface ConflictSection {
  id: string;
  filePath: string;
  sectionName: string;
  ours: string;
  theirs: string;
}

export interface ConflictResolution {
  conflictId: string;
  resolution: "ours" | "theirs" | "manual";
  manualContent?: string;
}

export interface ChangedFile {
  path: string;
  status: "added" | "modified" | "deleted";
  additions: number;
  deletions: number;
}

export type GitOperation =
  | "commit"
  | "push"
  | "pull"
  | "create-branch"
  | "switch-branch"
  | "diff"
  | "create-repo"
  | "import-repo"
  | "import-zip"
  | "check-name"
  | "resolve-conflicts"
  | "load-config"
  | "fetch-branches"
  | "fetch-status"
  | "discard";

export type SyncStatus = "idle" | "syncing" | "error";

export type GitSidebarPanel = "commit" | "compare" | "create-branch" | "conflicts" | "history" | null;

// ── Request/Response Types ──────────────────────────────────────────────────

export interface CreateRepoRequest {
  name: string;
  provider: string;
  templateId?: string;
  runtimeId?: string;
  projectId?: string;
}

export interface CreateRepoResponse {
  pipelineId: string;
  repoUrl: string;
  defaultBranch: string;
  initialCommitSha: string;
}

export interface ImportRepoRequest {
  provider: string;
  repoOwner: string;
  repoName: string;
}

export interface ImportFromRepoResult {
  pipelineId: string;
  projectId: string;
  repoUrl: string;
  branch: string;
  importResult: {
    created: number;
    updated: number;
    deleted: number;
    errors: string[];
  };
}

export interface ImportFromZipResult {
  pipelineId: string;
  projectId: string;
  repoUrl: string;
  branch: string;
  initialCommitSha: string;
  importResult: {
    created: number;
    updated: number;
    deleted: number;
    errors: string[];
  };
}

export interface PushResponse {
  commitSha: string;
  filesChanged: number;
  branch: string;
}

export interface PullResponse {
  hasConflicts: boolean;
  created: number;
  updated: number;
  deleted: number;
  conflicts: ConflictSection[];
}

// ── State & Actions ─────────────────────────────────────────────────────────

export interface PipelineGitState {
  config: PipelineGitConfig | null;
  branches: BranchInfo[];
  syncStatus: SyncStatus;
  lastCommitSha: string | null;
  lastSyncAt: string | null;
  error: string | null;
  operationInProgress: GitOperation | null;
  diffPanelOpen: boolean;
  diffData: DiffResult | null;
  conflictResolverOpen: boolean;
  conflicts: ConflictSection[];
  sidebarPanel: GitSidebarPanel;
  commitHistory: CommitHistoryItem[];
  commitHistoryLoading: boolean;
  /** Changed files detected between local and remote */
  changedFiles: ChangedFile[];
  changedFilesLoading: boolean;
}

export interface CommitHistoryItem {
  sha: string;
  message: string;
  author: string;
  date: string;
  filesChanged: number;
}

export interface PipelineGitActions {
  /** Fetch pipeline's git config */
  loadGitConfig: (pipelineId: string) => Promise<void>;
  /** Fetch all branches for the pipeline's repo */
  fetchBranches: (pipelineId: string) => Promise<void>;
  /** Fetch commit history for the current branch */
  fetchCommitHistory: (pipelineId: string, branch?: string) => Promise<void>;
  /** Create a new branch from source */
  createBranch: (pipelineId: string, sourceBranch: string, name: string) => Promise<void>;
  /** Switch to a different branch */
  switchBranch: (pipelineId: string, targetBranch: string) => Promise<void>;
  /** Serialize + commit + push pipeline state */
  push: (pipelineId: string, branch: string, message: string) => Promise<void>;
  /** Pull remote changes */
  pull: (pipelineId: string, branch: string) => Promise<void>;
  /** Open diff panel with comparison between refs */
  openDiff: (pipelineId: string, baseRef: string, headRef: string) => Promise<void>;
  /** Close diff panel and clear diff data */
  closeDiff: () => void;
  /** Submit conflict resolutions */
  resolveConflicts: (pipelineId: string, resolutions: ConflictResolution[]) => Promise<void>;
  /** Cancel conflict resolution and restore pre-pull state */
  cancelConflictResolution: () => void;
  /** Create a new repo + pipeline */
  createRepoAndPipeline: (req: CreateRepoRequest) => Promise<CreateRepoResponse | undefined>;
  /** Import pipeline from existing repo */
  importFromRepo: (req: ImportRepoRequest) => Promise<ImportFromRepoResult | undefined>;
  /** Import pipeline from zip file */
  importFromZip: (file: File, name: string, provider: string) => Promise<ImportFromZipResult | undefined>;
  /** Check if repo name is available */
  checkRepoName: (provider: string, name: string) => Promise<boolean>;
  /** Save current canvas state as a draft for a specific branch */
  saveBranchDraft: (pipelineId: string, branch: string, nodes: any[], edges: any[]) => Promise<void>;
  /** Get the saved draft for a specific branch */
  getBranchDraft: (pipelineId: string, branch: string) => Promise<{ nodes: any[]; edges: any[]; savedAt: string } | null>;
  /** Fetch changed files between local and remote */
  fetchStatus: (pipelineId: string) => Promise<void>;
  /** Discard local changes for specific file paths */
  discardChanges: (pipelineId: string, filePaths: string[]) => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
  /** Open the git sidebar to a specific panel */
  openSidebar: (panel: NonNullable<GitSidebarPanel>) => void;
  /** Close the git sidebar */
  closeSidebar: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineGitState = {
  config: null,
  branches: [],
  syncStatus: "idle",
  lastCommitSha: null,
  lastSyncAt: null,
  error: null,
  operationInProgress: null,
  diffPanelOpen: false,
  diffData: null,
  conflictResolverOpen: false,
  conflicts: [],
  sidebarPanel: null,
  commitHistory: [],
  commitHistoryLoading: false,
  changedFiles: [],
  changedFilesLoading: false,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineGitStore = create<PipelineGitState & PipelineGitActions>(
  (set, get) => ({
    ...initialState,

    loadGitConfig: async (pipelineId: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "load-config", error: null });
      try {
        const res = await apiClient.get<PipelineGitConfig>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/config`
        );
        if (res.success && res.data) {
          set({ config: res.data, syncStatus: "idle" });
        } else {
          set({ error: res.message || "Failed to load git config" });
        }
      } catch (e) {
        set({ error: (e as Error).message });
        toast.error("Failed to load git configuration");
      } finally {
        set({ operationInProgress: null });
      }
    },

    fetchBranches: async (pipelineId: string) => {
      // Don't block on operationInProgress — branch fetching is lightweight and non-blocking
      try {
        const res = await apiClient.get<any[]>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/branches`
        );
        if (res.success && res.data) {
          const rawBranches = Array.isArray(res.data) ? res.data : [];
          // Normalize snake_case backend response to camelCase BranchInfo
          const branches: BranchInfo[] = rawBranches.map((b: any) => ({
            name: b.name,
            lastCommitSha: b.last_commit_sha ?? b.lastCommitSha ?? "",
            ahead: b.ahead ?? 0,
            behind: b.behind ?? 0,
          }));
          set({ branches });
        }
      } catch {
        // Non-critical — silently ignore branch fetch failures
      }
    },

    fetchCommitHistory: async (pipelineId: string, branch?: string) => {
      set({ commitHistoryLoading: true, error: null });
      try {
        const params: Record<string, unknown> = { per_page: 30 };
        if (branch) params.branch = branch;
        const res = await apiClient.get<any[]>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/commits`,
          params
        );
        if (res.success && res.data) {
          const commits: CommitHistoryItem[] = (Array.isArray(res.data) ? res.data : []).map((c: any) => ({
            sha: c.sha ?? "",
            message: c.message ?? "",
            author: c.author ?? "",
            date: c.date ?? "",
            filesChanged: c.files_changed ?? c.filesChanged ?? 0,
          }));
          set({ commitHistory: commits });
        } else {
          set({ error: res.message || "Failed to fetch commit history" });
        }
      } catch (e) {
        set({ error: (e as Error).message });
        toast.error("Failed to fetch commit history");
      } finally {
        set({ commitHistoryLoading: false });
      }
    },

    createBranch: async (pipelineId: string, sourceBranch: string, name: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "create-branch", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<any>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/branches`,
          { sourceBranch, newBranchName: name }
        );
        if (res.success && res.data) {
          const raw = res.data;
          const newBranch: BranchInfo = {
            name: raw.name,
            lastCommitSha: raw.last_commit_sha ?? raw.lastCommitSha ?? "",
            ahead: raw.ahead ?? 0,
            behind: raw.behind ?? 0,
          };
          set((state) => ({
            branches: [...state.branches, newBranch],
            config: state.config
              ? { ...state.config, currentBranch: name }
              : null,
            syncStatus: "idle",
          }));
        } else {
          set({ error: res.message || "Failed to create branch", syncStatus: "error" });
          toast.error(res.message || "Failed to create branch");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to create branch");
      } finally {
        set({ operationInProgress: null });
      }
    },

    switchBranch: async (pipelineId: string, targetBranch: string) => {
      if (get().operationInProgress) return;

      set({ operationInProgress: "switch-branch", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<{ canvasState?: { nodes: any[]; connections: any[] } | null }>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/branches/switch`,
          { targetBranch }
        );
        if (res.success) {
          set((state) => ({
            config: state.config
              ? { ...state.config, currentBranch: targetBranch }
              : null,
            syncStatus: "idle",
          }));

          // Apply canvas state from the Git branch (do NOT reload components from DB)
          try {
            const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
            const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
            const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
            const { skipNextComponentLoad } = await import("@/stores/pipeline-components-store");

            // Apply canvas state directly from Git — this is the source of truth for the target branch
            const canvasState = res.data?.canvasState;
            if (canvasState && canvasState.nodes) {
              const nodes = canvasState.nodes || [];
              const connections = canvasState.connections || [];

              // Clear the components cache and prevent any subsequent loadFromBackend from overriding
              usePipelineComponentsStore.setState((s) => {
                const newMap = { ...s.componentsMap };
                delete newMap[pipelineId];
                return { componentsMap: newMap };
              });
              skipNextComponentLoad(pipelineId);

              // Update the workspace store with the branch's canvas state
              useWorkspaceStore.setState({ nodes, connections });

              // Also update the pipeline canvas map so tab switching preserves state
              usePipelineBuilderStore.setState((s) => ({
                pipelineCanvasMap: {
                  ...s.pipelineCanvasMap,
                  [pipelineId]: { nodes, connections },
                },
              }));
            } else {
              // No canvas state from Git — fall back to reloading from DB
              await usePipelineBuilderStore.getState().openPipeline(pipelineId);
            }
          } catch {
            // Non-critical — UI may be slightly stale but won't break
          }
        } else {
          set({ error: res.message || "Failed to switch branch", syncStatus: "error" });
          toast.error(res.message || "Failed to switch branch");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to switch branch");
      } finally {
        set({ operationInProgress: null });
      }
    },

    push: async (pipelineId: string, branch: string, message: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "push", syncStatus: "syncing", error: null });
      try {
        // Sync local components to backend before push so serializer has latest state
        try {
          const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
          const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
          // Save canvas state (drafts) first
          await usePipelineBuilderStore.getState().saveAllProgress();
          // Then sync components
          await usePipelineComponentsStore.getState().syncToBackend(pipelineId);
        } catch {
          // Non-critical — proceed with push using whatever is in backend
        }

        const res = await apiClient.post<PushResponse>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/push`,
          { branch, commitMessage: message }
        );
        if (res.success && res.data) {
          set({
            lastCommitSha: res.data.commitSha,
            lastSyncAt: new Date().toISOString(),
            syncStatus: "idle",
            changedFiles: [],
          });

          // Mark canvas as synced (not draft) after successful push
          try {
            const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
            useWorkspaceStore.setState({ isDraft: false });
          } catch {}

          toast.success("Committed and pushed successfully");
        } else {
          set({ syncStatus: "error", error: res.message || "Push failed" });
          toast.error(res.message || "Push rejected — remote has newer changes. Pull first.");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Push failed. Please try again.");
      } finally {
        set({ operationInProgress: null });
      }
    },

    pull: async (pipelineId: string, branch: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "pull", syncStatus: "syncing", error: null });
      try {
        // Save current canvas state to backend BEFORE pull so conflict detection
        // compares the actual current state (not stale drafts from last pull)
        try {
          const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
          await usePipelineBuilderStore.getState().saveAllProgress();
          const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
          await usePipelineComponentsStore.getState().syncToBackend(pipelineId);
        } catch {
          // Non-critical — proceed with pull using whatever is in backend
        }

        const res = await apiClient.post<any>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/pull`,
          { branch }
        );
        if (res.success && res.data) {
          const raw = res.data;
          const hasConflicts = raw.has_conflicts ?? raw.hasConflicts ?? false;

          if (hasConflicts) {
            // Normalize conflicts from snake_case backend response
            const rawConflicts = raw.conflicts ?? [];
            const conflicts: ConflictSection[] = rawConflicts.map((c: any) => ({
              id: c.id ?? "",
              filePath: c.file_path ?? c.filePath ?? "",
              sectionName: c.section_name ?? c.sectionName ?? "",
              ours: c.ours ?? "",
              theirs: c.theirs ?? "",
            }));
            set({
              conflicts,
              conflictResolverOpen: true,
              syncStatus: "idle",
            });
          } else {
            // After successful pull, update lastCommitSha to match the remote HEAD
            // so the pull badge clears
            const pulledBranchSha = raw.last_commit_sha ?? raw.lastCommitSha ?? null;
            set({
              lastCommitSha: pulledBranchSha,
              lastSyncAt: new Date().toISOString(),
              syncStatus: "idle",
              conflictResolverOpen: false,
              conflicts: [],
            });

            // Apply pulled state to the canvas
            try {
              const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
              const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
              const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");

              const canvasState = raw.canvas_state ?? raw.canvasState ?? null;

              if (canvasState && canvasState.nodes && canvasState.nodes.length > 0) {
                const nodes = canvasState.nodes;
                const connections = canvasState.connections ?? [];

                // Clear stale component cache
                usePipelineComponentsStore.setState((s) => {
                  const newMap = { ...s.componentsMap };
                  delete newMap[pipelineId];
                  return { componentsMap: newMap };
                });

                // Apply nodes first, then connections after the next paint so ReactFlow
                // registers nodes before edges reference them
                useWorkspaceStore.setState({ nodes, connections: [] });
                usePipelineBuilderStore.setState((s) => ({
                  pipelineCanvasMap: {
                    ...s.pipelineCanvasMap,
                    [pipelineId]: { nodes, connections },
                  },
                  pipelines: s.pipelines.map((p) =>
                    p.id === pipelineId
                      ? { ...p, nodeCount: nodes.length, connectionCount: connections.length, lastUpdated: "Just now" }
                      : p
                  ),
                }));

                // Apply connections after two animation frames to ensure React has
                // committed nodes to the DOM (more reliable than fixed timeout)
                await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                useWorkspaceStore.setState({ connections });

                // Reload components from backend
                await usePipelineComponentsStore.getState().loadFromBackend(pipelineId);
              } else {
                // No canvas_state — full reload from backend
                await usePipelineBuilderStore.getState().openPipeline(pipelineId);
              }

              // Refresh ALL sibling pipelines in the project so their canvases are up-to-date
              try {
                const builderState = usePipelineBuilderStore.getState();
                const activePipeline = builderState.pipelines.find((p) => p.id === pipelineId);
                if (activePipeline) {
                  // Get all other pipeline tabs that are open (same project)
                  const siblingTabs = builderState.tabs.filter(
                    (t) => t.pipelineId !== pipelineId
                  );
                  if (siblingTabs.length > 0) {
                    // Reload each sibling pipeline's data from the backend
                    const { apiClient: api } = await import("@/lib/api/client");
                    for (const tab of siblingTabs) {
                      try {
                        const pRes = await api.get<any>(`/pipelines/${tab.pipelineId}`);
                        if (pRes.success && pRes.data) {
                          const pData = pRes.data;
                          let sibNodes: any[] = [];
                          let sibConns: any[] = [];
                          if (pData.drafts && pData.drafts.length > 0) {
                            const latestDraft = pData.drafts[pData.drafts.length - 1];
                            sibNodes = latestDraft.nodes ?? [];
                            sibConns = latestDraft.connections ?? [];
                          }
                          // Update the canvas map for this sibling
                          usePipelineBuilderStore.setState((s) => ({
                            pipelineCanvasMap: {
                              ...s.pipelineCanvasMap,
                              [tab.pipelineId]: { nodes: sibNodes, connections: sibConns },
                            },
                          }));
                          // Clear stale component cache for sibling
                          usePipelineComponentsStore.setState((s) => {
                            const newMap = { ...s.componentsMap };
                            delete newMap[tab.pipelineId];
                            return { componentsMap: newMap };
                          });
                        }
                      } catch {
                        // Non-critical — sibling will refresh on tab switch
                      }
                    }
                  }
                }
              } catch {
                // Non-critical
              }

              // Reload the full project to pick up any NEW pipelines added by remote
              try {
                const builderState2 = usePipelineBuilderStore.getState();
                // Find the project ID from the current pipeline
                const currentPipeline = builderState2.pipelines.find((p) => p.id === pipelineId);
                const pProjectId = currentPipeline?.pipelineProjectId;
                if (pProjectId) {
                  const { usePipelinesStore } = await import("@/stores/pipelines-store");
                  const pipelinesStoreState = usePipelinesStore.getState();
                  const freshPipelines = await pipelinesStoreState.fetchByProject(pProjectId);
                  // Check if there are new pipelines not yet in the tabs
                  const existingTabIds = new Set(builderState2.tabs.map((t) => t.pipelineId));
                  const newPipelines = freshPipelines.filter((p) => !existingTabIds.has(p.id));
                  if (newPipelines.length > 0) {
                    // Add new pipeline tabs
                    const newTabs = newPipelines.map((p) => ({
                      id: `tab-${p.id}`,
                      pipelineId: p.id,
                      label: p.name,
                      isActive: false,
                    }));
                    usePipelineBuilderStore.setState((s) => ({
                      tabs: [...s.tabs, ...newTabs],
                      pipelines: [
                        ...s.pipelines,
                        ...newPipelines.map((p) => ({
                          id: p.id,
                          name: p.name,
                          status: p.status || "draft",
                          environment: p.environment || "DEV",
                          nodeCount: p.drafts?.[0]?.nodes?.length ?? 0,
                          connectionCount: p.drafts?.[0]?.connections?.length ?? 0,
                          lastUpdated: "Just now",
                          pipelineProjectId: pProjectId,
                        })),
                      ],
                    }));
                  }
                }
              } catch {
                // Non-critical — user can refresh manually
              }
            } catch {
              // Non-critical — user can manually refresh
            }

            // Refresh branches to update ahead/behind counts
            get().fetchBranches(pipelineId);

            // Mark canvas as synced after successful pull
            try {
              useWorkspaceStore.setState({ isDraft: false });
            } catch {}

            toast.success("Pulled remote changes successfully");
          }
        } else {
          set({ syncStatus: "error", error: res.message || "Pull failed" });
          toast.error(res.message || "Pull failed");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Pull failed. Please try again.");
      } finally {
        set({ operationInProgress: null });
      }
    },

    openDiff: async (pipelineId: string, baseRef: string, headRef: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "diff", error: null });
      try {
        const res = await apiClient.get<DiffResult>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/diff`,
          { base: baseRef, head: headRef }
        );
        if (res.success && res.data) {
          set({ diffData: res.data, diffPanelOpen: true });
        } else {
          set({ error: res.message || "Failed to load diff" });
          toast.error(res.message || "Failed to load diff");
        }
      } catch (e) {
        set({ error: (e as Error).message });
        toast.error("Failed to load diff");
      } finally {
        set({ operationInProgress: null });
      }
    },

    closeDiff: () => {
      set({ diffPanelOpen: false, diffData: null });
    },

    resolveConflicts: async (pipelineId: string, resolutions: ConflictResolution[]) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "resolve-conflicts", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<any>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/conflicts/resolve`,
          { resolutions }
        );
        if (res.success && res.data) {
          const raw = res.data;
          set({
            conflicts: [],
            conflictResolverOpen: false,
            lastCommitSha: raw.commit_sha ?? raw.commitSha ?? null,
            lastSyncAt: new Date().toISOString(),
            syncStatus: "idle",
          });

          // Apply the resolved canvas state directly if provided by backend
          const canvasState = raw.canvas_state ?? raw.canvasState ?? null;

          try {
            const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
            const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
            const { usePipelineComponentsStore, skipNextComponentLoad } = await import("@/stores/pipeline-components-store");

            if (canvasState && canvasState.nodes && canvasState.nodes.length > 0) {
              // Directly apply resolved canvas state — avoids race conditions from openPipeline
              const nodes = canvasState.nodes;
              const connections = canvasState.connections ?? [];

              // Clear stale component cache and prevent loadFromBackend from overriding
              usePipelineComponentsStore.setState((s) => {
                const newMap = { ...s.componentsMap };
                delete newMap[pipelineId];
                return { componentsMap: newMap };
              });
              skipNextComponentLoad(pipelineId);

              // Apply directly to workspace store (the canvas renderer source of truth)
              useWorkspaceStore.setState({ nodes, connections });

              // Update pipeline canvas map so tab switches and re-renders preserve state
              usePipelineBuilderStore.setState((s) => ({
                pipelineCanvasMap: {
                  ...s.pipelineCanvasMap,
                  [pipelineId]: { nodes, connections },
                },
              }));
            } else {
              // Fallback: reload from backend drafts when canvas_state is unavailable
              await usePipelineBuilderStore.getState().openPipeline(pipelineId);
            }
          } catch {
            // Non-critical — canvas may need manual refresh
          }

          // Refresh branches to update ahead/behind counts
          get().fetchBranches(pipelineId);
          toast.success("Conflicts resolved and committed successfully");
        } else {
          set({ syncStatus: "error", error: res.message || "Failed to resolve conflicts" });
          toast.error(res.message || "Failed to resolve conflicts");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to resolve conflicts");
      } finally {
        set({ operationInProgress: null });
      }
    },

    cancelConflictResolution: () => {
      set({
        conflicts: [],
        conflictResolverOpen: false,
        syncStatus: "idle",
        error: null,
      });
      // Refresh branches to reset stale ahead/behind indicators after cancel
      const { config } = get();
      if (config?.pipelineId) {
        get().fetchBranches(config.pipelineId);
      }
    },

    createRepoAndPipeline: async (req: CreateRepoRequest) => {
      if (get().operationInProgress) return undefined;
      set({ operationInProgress: "create-repo", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<CreateRepoResponse>(
          "/pipeline-git/repos",
          req
        );
        if (res.success && res.data) {
          set({
            config: {
              pipelineId: res.data.pipelineId,
              provider: req.provider,
              repoOwner: "",
              repoName: req.name,
              currentBranch: res.data.defaultBranch,
              defaultBranch: res.data.defaultBranch,
            },
            lastCommitSha: res.data.initialCommitSha,
            syncStatus: "idle",
          });
          return res.data;
        } else {
          set({ syncStatus: "error", error: res.message || "Failed to create repository" });
          toast.error(res.message || "Failed to create repository");
          return undefined;
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to create repository");
        return undefined;
      } finally {
        set({ operationInProgress: null });
      }
    },

    importFromRepo: async (req: ImportRepoRequest) => {
      if (get().operationInProgress) return undefined;
      set({ operationInProgress: "import-repo", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<any>(
          "/pipeline-git/import-repo",
          req
        );
        if (res.success && res.data) {
          // Normalize snake_case backend response to camelCase
          const raw = res.data;
          const result: ImportFromRepoResult = {
            pipelineId: raw.pipeline_id ?? raw.pipelineId,
            projectId: raw.project_id ?? raw.projectId,
            repoUrl: raw.repo_url ?? raw.repoUrl,
            branch: raw.branch,
            importResult: {
              created: (raw.import_result ?? raw.importResult)?.created ?? 0,
              updated: (raw.import_result ?? raw.importResult)?.updated ?? 0,
              deleted: (raw.import_result ?? raw.importResult)?.deleted ?? 0,
              errors: ((raw.import_result ?? raw.importResult)?.errors ?? []).map(
                (e: any) => (typeof e === "string" ? e : e.message ?? `${e.file_path}: ${e.error_type}`)
              ),
            },
          };

          set({
            config: {
              pipelineId: result.pipelineId,
              provider: req.provider,
              repoOwner: req.repoOwner,
              repoName: req.repoName,
              currentBranch: result.branch,
              defaultBranch: result.branch,
            },
            syncStatus: "idle",
          });
          return result;
        } else {
          set({ syncStatus: "error", error: res.message || "Failed to import from repository" });
          toast.error(res.message || "Failed to import from repository");
          return undefined;
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to import from repository");
        return undefined;
      } finally {
        set({ operationInProgress: null });
      }
    },

    importFromZip: async (file: File, name: string, provider: string) => {
      if (get().operationInProgress) return undefined;
      set({ operationInProgress: "import-zip", syncStatus: "syncing", error: null });
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("pipelineName", name);
        formData.append("provider", provider);

        // Use fetch directly for multipart/form-data upload
        const token = document.cookie
          .split("; ")
          .find((c) => c.startsWith("access_token="));
        const accessToken = token
          ? decodeURIComponent(token.split("=")[1])
          : "";

        const baseUrl =
          process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

        const response = await fetch(
          `${baseUrl}/api/v1/pipeline-git/import-zip`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            body: formData,
          }
        );

        const envelope = await response.json();
        const isWrapped = "success" in envelope && "data" in envelope;
        const success = isWrapped ? envelope.success : response.ok;
        const raw = (isWrapped ? envelope.data : envelope) as any;

        if (success && raw) {
          // Normalize snake_case to camelCase
          const data: ImportFromZipResult = {
            pipelineId: raw.pipeline_id ?? raw.pipelineId,
            projectId: raw.project_id ?? raw.projectId,
            repoUrl: raw.repo_url ?? raw.repoUrl,
            branch: raw.branch,
            initialCommitSha: raw.initial_commit_sha ?? raw.initialCommitSha,
            importResult: {
              created: (raw.import_result ?? raw.importResult)?.created ?? 0,
              updated: (raw.import_result ?? raw.importResult)?.updated ?? 0,
              deleted: (raw.import_result ?? raw.importResult)?.deleted ?? 0,
              errors: ((raw.import_result ?? raw.importResult)?.errors ?? []).map(
                (e: any) => (typeof e === "string" ? e : e.message ?? `${e.file_path}: ${e.error_type}`)
              ),
            },
          };
          set({
            config: {
              pipelineId: data.pipelineId,
              provider,
              repoOwner: "",
              repoName: name,
              currentBranch: data.branch,
              defaultBranch: data.branch,
            },
            lastCommitSha: data.initialCommitSha,
            syncStatus: "idle",
          });
          return data;
        } else {
          const message = envelope.message || "Failed to import from zip";
          set({ syncStatus: "error", error: message });
          toast.error(message);
          return undefined;
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to import from zip");
        return undefined;
      } finally {
        set({ operationInProgress: null });
      }
    },

    checkRepoName: async (provider: string, name: string) => {
      // Name checking is lightweight and should NOT block on or set operationInProgress
      try {
        const res = await apiClient.get<{ exists: boolean }>(
          `/pipeline-git/repos/check-name`,
          { provider, name }
        );
        if (res.success && res.data) {
          // API returns { exists: true/false } — we want "available" = !exists
          return !res.data.exists;
        }
        return false;
      } catch {
        return false;
      }
    },

    saveBranchDraft: async (pipelineId: string, branch: string, nodes: any[], edges: any[]) => {
      try {
        await apiClient.post(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/drafts/save`,
          { branch, nodes, edges }
        );
      } catch (e) {
        console.error("Failed to save branch draft:", e);
        toast.error("Failed to save branch draft");
      }
    },

    getBranchDraft: async (pipelineId: string, branch: string) => {
      try {
        const res = await apiClient.get<{ nodes: any[]; edges: any[]; savedAt: string } | null>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/drafts/${encodeURIComponent(branch)}`
        );
        if (res.success && res.data) {
          return res.data;
        }
        return null;
      } catch {
        return null;
      }
    },

    fetchStatus: async (pipelineId: string) => {
      set({ changedFilesLoading: true, error: null });
      try {
        // Save canvas state to backend before computing status
        try {
          const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
          await usePipelineBuilderStore.getState().saveAllProgress();
          const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
          await usePipelineComponentsStore.getState().syncToBackend(pipelineId);
        } catch {
          // Non-critical
        }

        // Use the current branch from config so we compare against the correct remote branch
        const currentBranch = get().config?.currentBranch;
        const params: Record<string, string> = {};
        if (currentBranch) {
          params.branch = currentBranch;
        }

        const res = await apiClient.get<{ changes: ChangedFile[] }>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/status`,
          params
        );
        if (res.success && res.data) {
          const rawChanges = res.data.changes ?? [];
          const changes: ChangedFile[] = rawChanges.map((c: any) => ({
            path: c.path ?? "",
            status: c.status ?? "modified",
            additions: c.additions ?? 0,
            deletions: c.deletions ?? 0,
          }));
          set({ changedFiles: changes });
        } else {
          set({ error: res.message || "Failed to fetch status" });
        }
      } catch (e) {
        set({ error: (e as Error).message });
      } finally {
        set({ changedFilesLoading: false });
      }
    },

    discardChanges: async (pipelineId: string, filePaths: string[]) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "discard", syncStatus: "syncing", error: null });
      try {
        const currentBranch = get().config?.currentBranch;
        const res = await apiClient.post<{ files_reverted: number }>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/discard`,
          { filePaths, branch: currentBranch }
        );
        if (res.success) {
          // Remove discarded files from the changed files list
          set((state) => ({
            changedFiles: state.changedFiles.filter((f) => !filePaths.includes(f.path)),
            syncStatus: "idle",
          }));

          // Reload pipeline canvas to reflect reverted state
          try {
            const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");
            await usePipelineBuilderStore.getState().openPipeline(pipelineId);
          } catch {
            // Non-critical
          }
          toast.success("Changes discarded successfully");
        } else {
          set({ syncStatus: "error", error: res.message || "Failed to discard changes" });
          toast.error(res.message || "Failed to discard changes");
        }
      } catch (e) {
        set({ error: (e as Error).message, syncStatus: "error" });
        toast.error("Failed to discard changes");
      } finally {
        set({ operationInProgress: null });
      }
    },

    reset: () => set({ ...initialState }),

    openSidebar: (panel) => set({ sidebarPanel: panel }),

    closeSidebar: () => set({ sidebarPanel: null }),
  })
);
