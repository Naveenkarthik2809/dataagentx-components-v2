/**
 * Git Sync Types — Shared type definitions for git sync operations.
 *
 * Used by: pipeline-git-store, conflict-resolver, git-sidebar, diff-panel,
 * workspace-topbar, pipeline-onboarding.
 */

// ── Core Types ──────────────────────────────────────────────────────────────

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

export interface CommitHistoryItem {
  sha: string;
  message: string;
  author: string;
  date: string;
  filesChanged: number;
}

// ── Diff Types ──────────────────────────────────────────────────────────────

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

export interface ChangedFile {
  path: string;
  status: "added" | "modified" | "deleted";
  additions: number;
  deletions: number;
}

// ── Conflict Types ──────────────────────────────────────────────────────────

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

// ── Operation Types ─────────────────────────────────────────────────────────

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

export interface ImportResult {
  created: number;
  updated: number;
  deleted: number;
  errors: string[];
}

export interface ImportFromRepoResult {
  pipelineId: string;
  projectId: string;
  repoUrl: string;
  branch: string;
  importResult: ImportResult;
}

export interface ImportFromZipResult {
  pipelineId: string;
  projectId: string;
  repoUrl: string;
  branch: string;
  initialCommitSha: string;
  importResult: ImportResult;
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
