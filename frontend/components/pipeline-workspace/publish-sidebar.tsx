"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

export interface PublishSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const PANEL_WIDTH = 320;

/**
 * PublishSidebar — Sliding right panel for staging, committing, and pushing
 * pipeline changes. Replaces the previous CommitDialog modal.
 * Does NOT block interaction with the rest of the workspace.
 */
export function PublishSidebar({ isOpen, onClose }: PublishSidebarProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [commitMessage, setCommitMessage] = useState("");

  // File sync store selectors
  const getModifiedFiles = useFileSyncStore((s) => s.getModifiedFiles);
  const stagedFiles = useFileSyncStore((s) => s.stagedFiles);
  const stageFile = useFileSyncStore((s) => s.stageFile);
  const unstageFile = useFileSyncStore((s) => s.unstageFile);
  const stageAll = useFileSyncStore((s) => s.stageAll);
  const commit = useFileSyncStore((s) => s.commit);
  const push = useFileSyncStore((s) => s.push);

  // Workspace store
  const setPublishSidebarOpen = useWorkspaceStore(
    (s) => s.setPublishSidebarOpen,
  );

  const modifiedFiles = getModifiedFiles();

  const isCommitDisabled =
    stagedFiles.length === 0 || commitMessage.trim() === "";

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

    // Use a slight delay to avoid closing immediately on the same click that opens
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
    if (stagedFiles.includes(path)) {
      unstageFile(path);
    } else {
      stageFile(path);
    }
  }

  function handleCommitAndPush() {
    if (isCommitDisabled) return;
    commit(commitMessage);
    push();
    useWorkspaceStore.getState().setIsDraft(false);
    setCommitMessage("");
    onClose();
  }

  return (
    <div
      ref={panelRef}
      className={`fixed top-[var(--topbar-height)] z-40 h-[calc(100%-var(--topbar-height))] bg-surface-container-lowest border-l border-outline-variant shadow-lg flex flex-col transition-transform duration-300 ease-in-out ${
        isOpen ? "translate-x-0" : "translate-x-full"
      }`}
      style={{ width: `${PANEL_WIDTH}px`, right: "3rem" }}
      role="complementary"
      aria-label="Publish sidebar"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
        <h2 className="text-sm font-semibold text-on-surface">
          Publish Changes
        </h2>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
          aria-label="Close publish sidebar"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      {/* Staged files list */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {/* Stage All button */}
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">
            Changed Files ({modifiedFiles.length})
          </span>
          {modifiedFiles.length > 0 && (
            <button
              onClick={stageAll}
              className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
            >
              Stage All
            </button>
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
                  className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary cursor-pointer"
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
                      ? "text-green-600"
                      : file.fileStatus === "deleted"
                        ? "text-red-600"
                        : "text-amber-600"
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
      <div className="border-t border-outline-variant px-4 py-3 space-y-3">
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
            className="w-full px-3 py-2 text-sm border border-outline-variant rounded bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none resize-none"
          />
        </div>

        <button
          onClick={handleCommitAndPush}
          disabled={isCommitDisabled}
          className="w-full py-2 px-4 text-sm font-medium rounded bg-primary text-on-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Commit & Push
          {stagedFiles.length > 0 && (
            <span className="ml-1">({stagedFiles.length})</span>
          )}
        </button>
      </div>
    </div>
  );
}
