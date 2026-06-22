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
  | "fetch-branches";

export type SyncStatus = "idle" | "syncing" | "error";

export type GitSidebarPanel = "commit" | "compare" | "create-branch" | "conflicts" | null;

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
}

export interface PipelineGitActions {
  /** Fetch pipeline's git config */
  loadGitConfig: (pipelineId: string) => Promise<void>;
  /** Fetch all branches for the pipeline's repo */
  fetchBranches: (pipelineId: string) => Promise<void>;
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
      if (get().operationInProgress) return;
      set({ operationInProgress: "fetch-branches", error: null });
      try {
        const res = await apiClient.get<BranchInfo[]>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/branches`
        );
        if (res.success && res.data) {
          set({ branches: res.data });
        } else {
          set({ error: res.message || "Failed to fetch branches" });
          toast.error("Failed to fetch branches");
        }
      } catch (e) {
        set({ error: (e as Error).message });
        toast.error("Failed to fetch branches");
      } finally {
        set({ operationInProgress: null });
      }
    },

    createBranch: async (pipelineId: string, sourceBranch: string, name: string) => {
      if (get().operationInProgress) return;
      set({ operationInProgress: "create-branch", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<BranchInfo>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/branches`,
          { sourceBranch, newBranchName: name }
        );
        if (res.success && res.data) {
          set((state) => ({
            branches: [...state.branches, res.data],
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

      // ── Dirty check guard ──────────────────────────────────────────────
      // Block branch switch if there are uncommitted local changes
      try {
        const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
        const componentsStore = usePipelineComponentsStore.getState();
        const isDirty = componentsStore.dirtyPipelines.has(pipelineId);

        if (isDirty) {
          const dirtyCount = Object.keys(componentsStore.componentsMap[pipelineId] ?? {}).length;
          toast.warning(
            `You have ${dirtyCount} uncommitted change${dirtyCount !== 1 ? "s" : ""}. Commit or discard before switching branches.`
          );
          return;
        }
      } catch {
        // If we can't check dirty state, proceed cautiously
      }

      set({ operationInProgress: "switch-branch", syncStatus: "syncing", error: null });
      try {
        const res = await apiClient.post<{ branch: string }>(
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

          // Reload components and pipeline data from the backend to reflect the branch state
          try {
            const { usePipelineComponentsStore } = await import("@/stores/pipeline-components-store");
            const { usePipelineBuilderStore } = await import("@/stores/pipeline-builder-store");

            // Reload components from the backend (they were replaced during branch switch)
            await usePipelineComponentsStore.getState().loadFromBackend(pipelineId);

            // Re-open the pipeline to reload its drafts/nodes from the backend
            await usePipelineBuilderStore.getState().openPipeline(pipelineId);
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
          });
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
        const res = await apiClient.post<PullResponse>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/pull`,
          { branch }
        );
        if (res.success && res.data) {
          if (res.data.hasConflicts) {
            set({
              conflicts: res.data.conflicts,
              conflictResolverOpen: true,
              syncStatus: "idle",
            });
          } else {
            set({
              lastSyncAt: new Date().toISOString(),
              syncStatus: "idle",
            });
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
        const res = await apiClient.post<PushResponse>(
          `/pipeline-git/${encodeURIComponent(pipelineId)}/conflicts/resolve`,
          { resolutions }
        );
        if (res.success && res.data) {
          set({
            conflicts: [],
            conflictResolverOpen: false,
            lastCommitSha: res.data.commitSha,
            lastSyncAt: new Date().toISOString(),
            syncStatus: "idle",
          });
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
        const res = await apiClient.post<ImportFromRepoResult>(
          "/pipeline-git/import-repo",
          req
        );
        if (res.success && res.data) {
          set({
            config: {
              pipelineId: res.data.pipelineId,
              provider: req.provider,
              repoOwner: req.repoOwner,
              repoName: req.repoName,
              currentBranch: res.data.branch,
              defaultBranch: res.data.branch,
            },
            syncStatus: "idle",
          });
          return res.data;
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
        const data = (isWrapped ? envelope.data : envelope) as ImportFromZipResult;

        if (success && data) {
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

    reset: () => set({ ...initialState }),

    openSidebar: (panel) => set({ sidebarPanel: panel }),

    closeSidebar: () => set({ sidebarPanel: null }),
  })
);
