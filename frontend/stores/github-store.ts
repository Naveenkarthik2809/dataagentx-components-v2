/**
 * GitHub Store — Manages GitHub operations state for the pipeline workspace.
 *
 * Provides actions for browsing repositories, branches, file trees,
 * fetching file contents, and committing/pushing changes.
 *
 * All operations call the /github/* backend proxy endpoints which resolve
 * the workspace's configured GitHub credentials.
 *
 * Data flow:
 *   UI → this store → apiClient → /github/* → GitHub API
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  description?: string;
  url?: string;
}

export interface GitHubBranch {
  name: string;
  sha: string;
  protected?: boolean;
}

export interface GitHubTreeItem {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

export interface GitHubFileContent {
  path: string;
  content: string;
  sha: string;
  encoding?: string;
}

export interface GitHubCommitFile {
  path: string;
  content: string;
}

export interface GitHubCommitResult {
  sha: string;
  message: string;
  url?: string;
}

export type PushStatus = "idle" | "pushing" | "success" | "error";

// ── State & Actions ─────────────────────────────────────────────────────────

export interface GitHubState {
  repos: GitHubRepo[];
  branches: GitHubBranch[];
  fileTree: GitHubTreeItem[];
  lastCommit: GitHubCommitResult | null;
  pushStatus: PushStatus;
  loading: boolean;
  error: string | null;
}

export interface GitHubActions {
  /** Fetch repositories for the configured GitHub org/user */
  fetchRepos: () => Promise<void>;
  /** Fetch repositories for a specific provider (github or gitlab) */
  fetchReposByProvider: (provider: string) => Promise<void>;
  /** Fetch branches for a specific repository */
  fetchBranches: (owner: string, repo: string) => Promise<void>;
  /** Fetch the file tree for a specific branch */
  fetchTree: (owner: string, repo: string, branch: string) => Promise<void>;
  /** Fetch file content at a given path */
  fetchContents: (owner: string, repo: string, path: string) => Promise<void>;
  /** Commit files and push to remote */
  commitAndPush: (
    owner: string,
    repo: string,
    branch: string,
    files: GitHubCommitFile[],
    message: string
  ) => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: GitHubState = {
  repos: [],
  branches: [],
  fileTree: [],
  lastCommit: null,
  pushStatus: "idle",
  loading: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useGitHubStore = create<GitHubState & GitHubActions>((set) => ({
  ...initialState,

  fetchRepos: async () => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<{ repositories: any[]; total_count: number } | any[]>("/github/repos");
      if (res.success && res.data) {
        // API may return { repositories: [...] } or a raw array
        const rawArray = Array.isArray(res.data)
          ? res.data
          : (res.data as { repositories: any[] }).repositories ?? [];

        // Normalize raw GitHub API objects to our GitHubRepo interface
        const repoArray: GitHubRepo[] = rawArray.map((r: any) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name ?? r.fullName ?? `${r.owner?.login ?? r.owner}/${r.name}`,
          owner: typeof r.owner === "string" ? r.owner : r.owner?.login ?? "",
          private: r.private ?? false,
          defaultBranch: r.default_branch ?? r.defaultBranch ?? "main",
          description: r.description ?? undefined,
          url: r.html_url ?? r.url ?? undefined,
        }));

        set({ repos: repoArray, loading: false });
      } else {
        set({ error: res.message || "Failed to fetch repositories", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchReposByProvider: async (provider: string) => {
    set({ loading: true, error: null, repos: [] });
    try {
      const res = await apiClient.get<{ repositories: any[] }>(
        `/pipeline-git/providers/${encodeURIComponent(provider)}/repos`
      );
      if (res.success && res.data) {
        const rawArray = Array.isArray(res.data)
          ? res.data
          : (res.data as { repositories: any[] }).repositories ?? [];

        const repoArray: GitHubRepo[] = rawArray.map((r: any) => ({
          id: r.id ?? 0,
          name: r.name ?? "",
          fullName: r.full_name ?? r.fullName ?? `${r.owner ?? ""}/${r.name ?? ""}`,
          owner: typeof r.owner === "string" ? r.owner : r.owner?.login ?? "",
          private: r.private ?? false,
          defaultBranch: r.default_branch ?? r.defaultBranch ?? "main",
          description: r.description ?? undefined,
          url: r.html_url ?? r.url ?? undefined,
        }));

        set({ repos: repoArray, loading: false });
      } else {
        set({ error: res.message || "Failed to fetch repositories", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchBranches: async (owner, repo) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<GitHubBranch[]>(
        `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`
      );
      if (res.success && res.data) {
        set({ branches: res.data, loading: false });
      } else {
        set({ error: res.message || "Failed to fetch branches", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchTree: async (owner, repo, branch) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<GitHubTreeItem[]>(
        `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tree/${encodeURIComponent(branch)}`
      );
      if (res.success && res.data) {
        set({ fileTree: res.data, loading: false });
      } else {
        set({ error: res.message || "Failed to fetch file tree", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchContents: async (owner, repo, path) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<GitHubFileContent>(
        `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(path)}`
      );
      if (res.success && res.data) {
        // File content is fetched on-demand; consumers read from the response.
        // We clear loading/error but don't store content in global state
        // since it's typically used ephemerally by the requesting component.
        set({ loading: false });
      } else {
        set({ error: res.message || "Failed to fetch file contents", loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  commitAndPush: async (owner, repo, branch, files, message) => {
    set({ pushStatus: "pushing", error: null });
    try {
      // Step 1: Create commit
      const commitRes = await apiClient.post<GitHubCommitResult>(
        `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
        { files, message, branch }
      );
      if (!commitRes.success || !commitRes.data) {
        set({
          pushStatus: "error",
          error: commitRes.message || "Failed to create commit",
        });
        return;
      }

      // Step 2: Push to remote
      const pushRes = await apiClient.post(
        `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/push`,
        { branch }
      );
      if (pushRes.success) {
        set({
          lastCommit: commitRes.data,
          pushStatus: "success",
        });
      } else {
        set({
          lastCommit: commitRes.data,
          pushStatus: "error",
          error: pushRes.message || "Commit created but push failed",
        });
      }
    } catch (e) {
      set({ pushStatus: "error", error: (e as Error).message });
    }
  },

  reset: () => set(initialState),
}));
