"use client";

/**
 * @deprecated Use PublishSidebar instead. This modal-based commit dialog
 * has been replaced by the sliding PublishSidebar panel that does not block
 * interaction with the rest of the workspace.
 * @see publish-sidebar.tsx
 */

import { useState } from "react";
import { useFileSyncStore } from "@/stores/file-sync-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";

interface CommitDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Git-like commit dialog for the pipeline workspace.
 * Displays modified/added/deleted files with staging checkboxes,
 * a commit message input, and Commit & Push action.
 */
export function CommitDialog({ isOpen, onClose }: CommitDialogProps) {
  const [commitMessage, setCommitMessage] = useState("");

  const getModifiedFiles = useFileSyncStore((s) => s.getModifiedFiles);
  const stagedFiles = useFileSyncStore((s) => s.stagedFiles);
  const stageFile = useFileSyncStore((s) => s.stageFile);
  const stageAll = useFileSyncStore((s) => s.stageAll);
  const unstageFile = useFileSyncStore((s) => s.unstageFile);
  const commit = useFileSyncStore((s) => s.commit);
  const push = useFileSyncStore((s) => s.push);

  const modifiedFiles = getModifiedFiles();
  const isCommitDisabled = commitMessage.trim().length === 0 || stagedFiles.length === 0;

  const handleToggleFile = (path: string) => {
    if (stagedFiles.includes(path)) {
      unstageFile(path);
    } else {
      stageFile(path);
    }
  };

  const handleCommitAndPush = () => {
    commit(commitMessage);
    push();
    setCommitMessage("");
    onClose();
  };

  const handleCancel = () => {
    setCommitMessage("");
    onClose();
  };

  return (
    <WorkspaceModal
      open={isOpen}
      onClose={handleCancel}
      title="Commit & Push"
      icon="cloud_upload"
      iconColor="text-primary"
      maxWidth="max-w-lg"
      footer={
        <>
          <ModalCancelButton onClick={handleCancel} />
          <ModalPrimaryButton
            onClick={handleCommitAndPush}
            disabled={isCommitDisabled}
          >
            Commit &amp; Push
          </ModalPrimaryButton>
        </>
      }
    >
      <div className="px-4 py-4 space-y-4 overflow-y-auto max-h-[50vh]">
        {/* File list with staging checkboxes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">
              Changed Files
            </span>
            <button
              type="button"
              onClick={stageAll}
              disabled={modifiedFiles.length === 0}
              className="text-xs font-medium text-primary hover:text-primary/80 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Stage All
            </button>
          </div>

          {modifiedFiles.length === 0 ? (
            <p className="text-sm text-on-surface-variant italic">
              No changes to commit.
            </p>
          ) : (
            <ul className="space-y-1">
              {modifiedFiles.map((file) => (
                <li
                  key={file.path}
                  className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-surface-container-high transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={stagedFiles.includes(file.path)}
                    onChange={() => handleToggleFile(file.path)}
                    className="h-3.5 w-3.5 rounded border-outline-variant text-primary focus:ring-primary"
                    aria-label={`Stage ${file.path}`}
                  />
                  <span className="text-sm text-on-surface truncate flex-1">
                    {file.path}
                  </span>
                  <FileStatusBadge status={file.fileStatus} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Commit message input */}
        <div className="space-y-1">
          <label
            htmlFor="commit-message"
            className="block text-xs font-medium text-on-surface-variant"
          >
            Commit Message
          </label>
          <input
            id="commit-message"
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder="Describe your changes..."
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>
    </WorkspaceModal>
  );
}

/** Badge showing file status with color coding */
function FileStatusBadge({ status }: { status: "added" | "modified" | "deleted" }) {
  const config = {
    added: { label: "A", className: "bg-green-100 text-green-700 border-green-300" },
    modified: { label: "M", className: "bg-amber-100 text-amber-700 border-amber-300" },
    deleted: { label: "D", className: "bg-red-100 text-red-700 border-red-300" },
  };

  const { label, className } = config[status];

  return (
    <span
      className={`inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold border rounded ${className}`}
      title={status}
    >
      {label}
    </span>
  );
}
