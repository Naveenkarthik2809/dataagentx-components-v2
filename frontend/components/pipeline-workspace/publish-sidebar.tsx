"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useGitHubStore, type GitHubCommitFile } from "@/stores/github-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useWorkspaceServicesStore } from "@/stores/workspace-services-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useFileSyncStore } from "@/stores/file-sync-store";

export interface PublishSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const PANEL_WIDTH = 320;

/**
 * PublishSidebar — Sliding right panel for staging, committing, and pushing
 * pipeline changes via the GitHub integration.
 *
 * Uses github-store.commitAndPush() to create a commit and push to the
 * configured GitHub repository. On success, updates the pipeline status
 * to "active" via pipelines-store.update().
 *
 * File staging/unstaging is managed as local state derived from the
 * file-sync-store's modified files list.
 */
export function PublishSidebar({ isOpen, onClose }: PublishSidebarProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [commitMessage, setCommitMessage] = useState("");
  const [stagedFiles, setStagedFiles] = useState<string[]>([]);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // GitHub store
  const commitAndPush = useGitHubStore((s) => s.commitAndPush);
  const pushStatus = useGitHubStore((s) => s.pushStatus);
  const lastCommit = useGitHubStore((s) => s.lastCommit);
  const githubError = useGitHubStore((s) => s.error);

  // Workspace services store — resolve GitHub config
  const services = useWorkspaceServicesStore((s) => s.data);
  const githubService = services.find(
    (s) => s.service_type === "github" && s.status === "active"
  );

  // File sync store — get modified files for display
  const getModifiedFiles = useFileSyncStore((s) => s.getModifiedFiles);
  const modifiedFiles = getModifiedFiles();

  // Pipeline stores
  const updatePipeline = usePipelinesStore((s) => s.update);
  const currentPipelineId = usePipelineBuilderStore(
    (s) => s.currentPipelineId
  );

  // Workspace store
  const setPublishSidebarOpen = useWorkspaceStore(
    (s) => s.setPublishSidebarOpen
  );

  const isCommitting = pushStatus === "pushing";
  const isCommitDisabled =
    stagedFiles.length === 0 || commitMessage.trim() === "" || isCommitting;

  // Derive GitHub config from workspace service
  const githubConfig = githubService?.config as
    | { default_org?: string; default_repo?: string; default_branch?: string }
    | undefined;
  const owner = githubConfig?.default_org ?? "";
  const repo = githubConfig?.default_repo ?? "";
  const branch = githubConfig?.default_branch ?? "main";

  const hasGitHubConfig = Boolean(owner && repo);

  // Reset success state when sidebar opens
  useEffect(() => {
    if (isOpen) {
      setPublishSuccess(false);
      setPublishError(null);
    }
  }, [isOpen]);

  // Click-outside detection
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    }

    const timeoutId = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 0);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  // Escape key to close
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  function handleToggleStage(path: string) {
    setStagedFiles((prev) =>
      prev.includes(path)
        ? prev.filter((p) => p !== path)
        : [...prev, path]
    );
  }

  function handleStageAll() {
    setStagedFiles(modifiedFiles.map((f) => f.path));
  }

  function handleUnstageAll() {
    setStagedFiles([]);
  }

  /**
   * Commit & Push: calls github-store.commitAndPush() with the staged files,
   * then updates pipeline status to "active" on success.
   */
  const handleCommitAndPush = useCallback(async () => {
    if (isCommitDisabled || !hasGitHubConfig) return;

    setPublishError(null);
    setPublishSuccess(false);

    // Build the files payload from staged file paths
    // Each staged file maps to a GitHubCommitFile with path and content
    const filesToCommit: GitHubCommitFile[] = modifiedFiles
      .filter((f) => stagedFiles.includes(f.path))
      .map((f) => ({
        path: f.path,
        content: "", // Content is resolved server-side from the pipeline drafts
      }));

    try {
      await commitAndPush(owner, repo, branch, filesToCommit, commitMessage);

      // Check if push was successful (store updates synchronously after await)
      const { pushStatus: finalStatus, error: finalError } =
        useGitHubStore.getState();

      if (finalStatus === "success") {
        // Update pipeline status to "active"
        if (currentPipelineId) {
          await updatePipeline(currentPipelineId, { status: "ACTIVE" });
        }

        // Mark as no longer a draft in workspace
        useWorkspaceStore.getState().setIsDraft(false);

        setPublishSuccess(true);
        setCommitMessage("");
        setStagedFiles([]);
      } else if (finalError) {
        setPublishError(finalError);
      }
    } catch (e) {
      setPublishError((e as Error).message);
    }
  }, [
    isCommitDisabled,
    hasGitHubConfig,
    owner,
    repo,
    branch,
    modifiedFiles,
    stagedFiles,
    commitMessage,
    commitAndPush,
    currentPipelineId,
    updatePipeline,
  ]);

  return (
    <div
      ref={panelRef}
      className={`absolute top-[64px] right-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg flex flex-col transition-all duration-300 ease-in-out overflow-hidden ${
        isOpen ? "opacity-100 translate-x-0" : "opacity-0 translate-x-4 pointer-events-none"
      }`}
      style={{ width: `${PANEL_WIDTH}px`, maxWidth: "50vw" }}
      role="complementary"
      aria-label="Publish sidebar"
    >
      {/* Resize handle — left edge, visible on hover */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-l-2xl" />

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline/20">
        <h2 className="text-sm font-semibold text-on-surface">
          Publish Changes
        </h2>
        <button
          onClick={onClose}
          className="p-1 rounded-md hover:bg-surface-container-low text-on-surface-variant/60 hover:text-on-surface transition-colors"
          aria-label="Close publish sidebar"
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      {/* GitHub config info */}
      {hasGitHubConfig ? (
        <div className="px-4 py-2 border-b border-outline/30 bg-surface-container-low">
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <Icon name="account_tree" size={14} />
            <span className="truncate">
              {owner}/{repo}
            </span>
            <span className="text-on-surface-variant/40">•</span>
            <span className="truncate">{branch}</span>
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 border-b border-outline-variant/50 bg-error/10">
          <p className="text-xs text-error">
            No GitHub integration configured. Go to Settings → Integrations to
            connect your repository.
          </p>
        </div>
      )}

      {/* Success banner */}
      {publishSuccess && lastCommit && (
        <div className="px-4 py-2 border-b border-outline-variant/50 bg-[#34c759]/10">
          <div className="flex items-center gap-2 text-xs text-[#34c759]">
            <Icon name="check_circle" size={16} />
            <span>
              Pushed successfully — {lastCommit.sha.slice(0, 7)}
            </span>
          </div>
        </div>
      )}

      {/* Error banner */}
      {(publishError || githubError) && !publishSuccess && (
        <div className="px-4 py-2 border-b border-outline-variant/50 bg-error/10">
          <p className="text-xs text-error">
            {publishError || githubError}
          </p>
        </div>
      )}

      {/* Modified files list */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {/* Stage All / Unstage All */}
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-on-surface-variant">
            Changed Files ({modifiedFiles.length})
          </span>
          {modifiedFiles.length > 0 && (
            <div className="flex gap-2">
              {stagedFiles.length < modifiedFiles.length ? (
                <button
                  onClick={handleStageAll}
                  className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                >
                  Stage All
                </button>
              ) : (
                <button
                  onClick={handleUnstageAll}
                  className="text-xs text-on-surface-variant hover:text-on-surface font-medium transition-colors"
                >
                  Unstage All
                </button>
              )}
            </div>
          )}
        </div>

        {modifiedFiles.length === 0 ? (
          <div className="text-sm text-on-surface-variant text-center py-8">
            No modified files
          </div>
        ) : (
          <ul className="space-y-1" role="list">
            {modifiedFiles.map((file) => (
              <li key={file.path} className="flex items-center gap-2 py-1.5">
                <input
                  type="checkbox"
                  checked={stagedFiles.includes(file.path)}
                  onChange={() => handleToggleStage(file.path)}
                  disabled={isCommitting}
                  className="h-4 w-4 rounded border-outline-variant/50 text-primary focus:ring-primary cursor-pointer disabled:opacity-50"
                  aria-label={`Stage ${file.path}`}
                />
                <Icon
                  name={
                    file.fileStatus === "added"
                      ? "add_circle"
                      : file.fileStatus === "deleted"
                        ? "remove_circle"
                        : "edit"
                  }
                  size={16}
                  className={
                    file.fileStatus === "added"
                      ? "text-tertiary"
                      : file.fileStatus === "deleted"
                        ? "text-error"
                        : "text-on-surface-variant"
                  }
                />
                <span className="text-xs text-on-surface truncate flex-1">
                  {file.path}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Commit message and action */}
      <div className="border-t border-outline-variant/50 px-4 py-3 space-y-3">
        <div>
          <label
            htmlFor="commit-message"
            className="block text-xs font-medium text-on-surface-variant mb-1"
          >
            Commit Message
          </label>
          <textarea
            id="commit-message"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder="Describe your changes..."
            rows={3}
            disabled={isCommitting}
            className="w-full px-3 py-2 text-sm border border-outline-variant/50 rounded bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none resize-none disabled:opacity-50"
          />
        </div>

        <button
          onClick={handleCommitAndPush}
          disabled={isCommitDisabled || !hasGitHubConfig}
          className="w-full py-2 px-4 text-sm font-medium rounded bg-primary text-on-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
        >
          {isCommitting ? (
            <>
              <Icon name="sync" size={16} className="animate-spin" />
              Pushing...
            </>
          ) : (
            <>
              Commit & Push
              {stagedFiles.length > 0 && (
                <span className="ml-1">({stagedFiles.length})</span>
              )}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
