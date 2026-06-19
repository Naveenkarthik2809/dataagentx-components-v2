"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { usePipelineGitStore } from "@/stores/pipeline-git-store";
import { Icon } from "@/components/ui/icon";
import { toast } from "sonner";

export interface GitToolbarProps {
  pipelineId: string;
}

/**
 * Persistent Git operations toolbar for the pipeline builder workspace.
 *
 * Renders conditionally when the pipeline has a git config. Displays:
 * - Branch name pill (clickable → dropdown with all branches + ahead/behind)
 * - Sync status indicator (idle/syncing/error)
 * - Action buttons: Create Branch, Commit, Pull, Compare Changes
 *
 * The "Commit" button opens an inline commit message input (1-72 chars).
 * Submitting calls push() which serializes + commits + pushes in one call.
 * There is no separate "Push" button since commit+push is a single operation.
 *
 * While an operation is in progress, the active button shows an inline spinner
 * and all other git buttons are disabled.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4
 */
export function GitToolbar({ pipelineId }: GitToolbarProps) {
  const config = usePipelineGitStore((s) => s.config);
  const syncStatus = usePipelineGitStore((s) => s.syncStatus);
  const operationInProgress = usePipelineGitStore((s) => s.operationInProgress);
  const branches = usePipelineGitStore((s) => s.branches);
  const push = usePipelineGitStore((s) => s.push);
  const pull = usePipelineGitStore((s) => s.pull);
  const createBranch = usePipelineGitStore((s) => s.createBranch);
  const switchBranch = usePipelineGitStore((s) => s.switchBranch);
  const fetchBranches = usePipelineGitStore((s) => s.fetchBranches);
  const openDiff = usePipelineGitStore((s) => s.openDiff);
  const lastCommitSha = usePipelineGitStore((s) => s.lastCommitSha);

  // Commit inline input state
  const [showCommitInput, setShowCommitInput] = useState(false);
  const [commitMessage, setCommitMessage] = useState("");
  const commitInputRef = useRef<HTMLInputElement>(null);

  // Focus the commit input when it appears
  useEffect(() => {
    if (showCommitInput && commitInputRef.current) {
      commitInputRef.current.focus();
    }
  }, [showCommitInput]);

  // Only render when pipeline has git config
  if (!config) return null;

  const isOperating = operationInProgress !== null;
  const isPushing = operationInProgress === "push" || operationInProgress === "commit";
  const isPulling = operationInProgress === "pull";

  const handleCommitClick = () => {
    if (showCommitInput || isOperating) return;
    setShowCommitInput(true);
    setCommitMessage("");
  };

  const handleCommitSubmit = async () => {
    const trimmed = commitMessage.trim();
    if (!trimmed || trimmed.length > 72) return;

    await push(pipelineId, config.currentBranch, trimmed);

    // Check store state after push to determine success vs failure.
    // The store handles error toasts internally (including push rejection).
    const storeState = usePipelineGitStore.getState();
    if (storeState.syncStatus !== "error") {
      setShowCommitInput(false);
      setCommitMessage("");
    }
    // On error: input stays open so user can retry (toast already shown by store)
  };

  const handleCommitKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCommitSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setShowCommitInput(false);
      setCommitMessage("");
    }
  };

  const handlePullClick = async () => {
    await pull(pipelineId, config.currentBranch);

    // The store handles opening conflictResolverOpen when conflicts are detected.
    // On success (no conflicts) show a success toast.
    const storeState = usePipelineGitStore.getState();
    if (!storeState.conflictResolverOpen && storeState.syncStatus !== "error") {
      toast.success("Pull complete");
    }
  };

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-low border border-outline-variant/30 rounded-xl">
      {/* Branch dropdown pill */}
      <BranchDropdown
        pipelineId={pipelineId}
        currentBranch={config.currentBranch}
        branches={branches}
        fetchBranches={fetchBranches}
        switchBranch={switchBranch}
        isOperating={isOperating}
        operationInProgress={operationInProgress}
      />

      {/* Sync status indicator */}
      <SyncStatusIndicator status={syncStatus} />

      {/* Divider */}
      <div className="w-px h-5 bg-outline-variant/30" />

      {/* Create Branch */}
      <CreateBranchButton
        pipelineId={pipelineId}
        currentBranch={config.currentBranch}
        branches={branches}
        createBranch={createBranch}
        isOperating={isOperating}
        operationInProgress={operationInProgress}
      />

      {/* Commit — inline input or button */}
      {showCommitInput ? (
        <div className="flex items-center gap-1.5">
          <input
            ref={commitInputRef}
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            onKeyDown={handleCommitKeyDown}
            placeholder="Commit message..."
            maxLength={72}
            disabled={isPushing}
            className={`
              px-2.5 py-1.5 w-[220px] rounded-lg border text-xs font-body
              bg-surface-container-lowest text-on-surface
              placeholder:text-on-surface-variant/50
              focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50
              ${isPushing ? "opacity-60 cursor-wait border-primary/20" : "border-outline-variant/30"}
            `}
            aria-label="Commit message input"
          />
          {isPushing ? (
            <div className="flex items-center justify-center w-8 h-8">
              <InlineButtonLoader />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCommitSubmit}
                disabled={!commitMessage.trim() || commitMessage.trim().length > 72}
                className="flex items-center justify-center w-7 h-7 rounded-md text-primary hover:bg-primary/10 disabled:text-on-surface-variant/40 disabled:cursor-not-allowed transition-colors"
                aria-label="Submit commit"
              >
                <Icon name="check" size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCommitInput(false);
                  setCommitMessage("");
                }}
                className="flex items-center justify-center w-7 h-7 rounded-md text-on-surface-variant hover:bg-error/10 hover:text-error transition-colors"
                aria-label="Cancel commit"
              >
                <Icon name="close" size={16} />
              </button>
            </>
          )}
        </div>
      ) : (
        <GitActionButton
          icon="cloud_upload"
          label="Commit"
          isLoading={isPushing}
          disabled={isOperating && !isPushing}
          onClick={handleCommitClick}
        />
      )}

      {/* Pull */}
      <GitActionButton
        icon="cloud_download"
        label="Pull"
        isLoading={isPulling}
        disabled={isOperating && !isPulling}
        onClick={handlePullClick}
      />

      {/* Compare Changes */}
      <GitActionButton
        icon="compare_arrows"
        label="Compare"
        isLoading={operationInProgress === "diff"}
        disabled={isOperating && operationInProgress !== "diff"}
        onClick={() => {
          openDiff(pipelineId, lastCommitSha || config.defaultBranch, "HEAD");
        }}
      />
    </div>
  );
}


// ── Branch Dropdown ───────────────────────────────────────────────────────

interface BranchDropdownProps {
  pipelineId: string;
  currentBranch: string;
  branches: { name: string; lastCommitSha: string; ahead: number; behind: number }[];
  fetchBranches: (pipelineId: string) => Promise<void>;
  switchBranch: (pipelineId: string, targetBranch: string) => Promise<void>;
  isOperating: boolean;
  operationInProgress: string | null;
}

/**
 * Branch name pill button that opens a dropdown listing all branches.
 * Clicking the pill fetches the branch list, then shows the dropdown.
 * Selecting a branch calls switchBranch and reloads the pipeline.
 *
 * Requirements: 6.1, 6.4, 6.5
 */
function BranchDropdown({
  pipelineId,
  currentBranch,
  branches,
  fetchBranches,
  switchBranch,
  isOperating,
  operationInProgress,
}: BranchDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isSwitching = operationInProgress === "switch-branch";
  const isFetching = operationInProgress === "fetch-branches";

  // Close dropdown on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handlePillClick = async () => {
    if (isOperating) return;
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    await fetchBranches(pipelineId);
    setIsOpen(true);
  };

  const handleSelectBranch = async (branchName: string) => {
    if (branchName === currentBranch) {
      setIsOpen(false);
      return;
    }
    setIsOpen(false);
    await switchBranch(pipelineId, branchName);
  };

  return (
    <div className="relative" ref={containerRef}>
      {/* Branch pill button */}
      <button
        type="button"
        onClick={handlePillClick}
        disabled={isOperating && !isFetching}
        className={`
          flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-outline-variant/30 text-xs font-label font-medium transition-colors
          ${isSwitching ? "bg-primary/10 text-primary border-primary/20 cursor-wait" : "bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"}
          ${isOperating && !isFetching && !isSwitching ? "opacity-50 cursor-not-allowed" : ""}
        `}
        aria-label="Switch branch"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        {isSwitching ? (
          <InlineButtonLoader />
        ) : (
          <>
            <Icon name="fork_right" size={14} className="text-on-surface-variant" />
            <span className="truncate max-w-[120px]">{currentBranch}</span>
            <Icon name="expand_more" size={14} className="text-on-surface-variant" />
          </>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div
          className="absolute top-full left-0 mt-1 z-50 min-w-[220px] max-h-[280px] overflow-y-auto rounded-lg border border-outline-variant/30 bg-surface-container-lowest shadow-lg"
          role="listbox"
          aria-label="Branch list"
        >
          {isFetching ? (
            <div className="flex items-center justify-center py-4 text-xs text-on-surface-variant">
              <InlineButtonLoader />
              <span className="ml-2">Loading branches...</span>
            </div>
          ) : branches.length === 0 ? (
            <div className="px-3 py-3 text-xs text-on-surface-variant">
              No branches found
            </div>
          ) : (
            branches.map((branch) => (
              <button
                key={branch.name}
                type="button"
                role="option"
                aria-selected={branch.name === currentBranch}
                onClick={() => handleSelectBranch(branch.name)}
                className={`
                  flex items-center justify-between w-full px-3 py-2 text-xs text-left transition-colors
                  ${branch.name === currentBranch
                    ? "bg-primary/8 text-primary font-medium"
                    : "text-on-surface hover:bg-surface-container-low"
                  }
                `}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    name={branch.name === currentBranch ? "check" : "fork_right"}
                    size={14}
                    className={branch.name === currentBranch ? "text-primary" : "text-on-surface-variant"}
                  />
                  <span className="truncate">{branch.name}</span>
                </div>

                {/* Ahead/behind indicators */}
                {(branch.ahead > 0 || branch.behind > 0) && (
                  <div className="flex items-center gap-1.5 ml-2 shrink-0 text-[10px] font-mono text-on-surface-variant">
                    {branch.ahead > 0 && (
                      <span className="flex items-center gap-0.5 text-tertiary" title={`${branch.ahead} ahead`}>
                        <Icon name="arrow_upward" size={10} />
                        {branch.ahead}
                      </span>
                    )}
                    {branch.behind > 0 && (
                      <span className="flex items-center gap-0.5 text-error" title={`${branch.behind} behind`}>
                        <Icon name="arrow_downward" size={10} />
                        {branch.behind}
                      </span>
                    )}
                  </div>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}


// ── Create Branch Button with Inline Input ────────────────────────────────

interface CreateBranchButtonProps {
  pipelineId: string;
  currentBranch: string;
  branches: { name: string; lastCommitSha: string; ahead: number; behind: number }[];
  createBranch: (pipelineId: string, sourceBranch: string, name: string) => Promise<void>;
  isOperating: boolean;
  operationInProgress: string | null;
}

/** Git ref name validation: alphanumeric, `/`, `.`, `-`, `_`. No spaces. */
const GIT_REF_REGEX = /^[a-zA-Z0-9/_.\-]+$/;

function validateBranchName(name: string): string | null {
  if (!name.trim()) return "Branch name is required";
  if (name.includes(" ")) return "No spaces allowed";
  if (!GIT_REF_REGEX.test(name)) return "Invalid characters. Use alphanumeric, /, ., -, _";
  if (name.startsWith("-") || name.endsWith("-")) return "Cannot start or end with hyphen";
  if (name.startsWith(".") || name.endsWith(".")) return "Cannot start or end with dot";
  if (name.includes("..")) return "Cannot contain consecutive dots";
  if (name.endsWith(".lock")) return "Cannot end with .lock";
  return null;
}

/**
 * Create Branch button that slides open an inline text input on click.
 * Validates branch name (git-ref compliant, no duplicates).
 * On submit, calls createBranch() and auto-switches to the new branch.
 *
 * Requirements: 6.1, 6.2, 6.3
 */
function CreateBranchButton({
  pipelineId,
  currentBranch,
  branches,
  createBranch,
  isOperating,
  operationInProgress,
}: CreateBranchButtonProps) {
  const [showInput, setShowInput] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isCreating = operationInProgress === "create-branch";

  // Focus input when it appears
  useEffect(() => {
    if (showInput && inputRef.current) {
      inputRef.current.focus();
    }
  }, [showInput]);

  // Close input on outside click
  useEffect(() => {
    if (!showInput) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        handleClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showInput]);

  const handleClose = useCallback(() => {
    setShowInput(false);
    setInputValue("");
    setValidationError(null);
  }, []);

  const handleOpen = () => {
    if (isOperating) return;
    setShowInput(true);
  };

  const handleInputChange = (value: string) => {
    setInputValue(value);
    // Clear validation error while typing
    if (validationError) setValidationError(null);
  };

  const handleSubmit = async () => {
    const trimmed = inputValue.trim();

    // Validate format
    const formatError = validateBranchName(trimmed);
    if (formatError) {
      setValidationError(formatError);
      return;
    }

    // Check for duplicate name
    const isDuplicate = branches.some(
      (b) => b.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setValidationError("Branch already exists");
      return;
    }

    // Submit
    handleClose();
    await createBranch(pipelineId, currentBranch, trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      handleClose();
    }
  };

  // Show loading state while creating
  if (isCreating) {
    return (
      <div className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[90px] rounded-lg bg-primary/10 text-primary border border-primary/20">
        <InlineButtonLoader />
      </div>
    );
  }

  return (
    <div className="relative flex items-center" ref={containerRef}>
      {/* Inline input (slide-in animation) */}
      <div
        className={`
          overflow-hidden transition-all duration-200 ease-out
          ${showInput ? "max-w-[220px] opacity-100 mr-1" : "max-w-0 opacity-0"}
        `}
      >
        <div className="flex flex-col">
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="New branch name..."
              className={`
                w-[160px] px-2 py-1 text-xs rounded-md border bg-surface-container-lowest
                font-mono text-on-surface placeholder:text-on-surface-variant/50
                focus:outline-none focus:ring-1 transition-colors
                ${validationError
                  ? "border-error focus:ring-error/30"
                  : "border-outline-variant/30 focus:ring-primary/30 focus:border-primary/50"
                }
              `}
              aria-label="New branch name"
              aria-invalid={!!validationError}
              aria-describedby={validationError ? "branch-validation-error" : undefined}
            />
            <button
              type="button"
              onClick={handleSubmit}
              className="p-1 rounded-md text-primary hover:bg-primary/10 transition-colors"
              aria-label="Create branch"
            >
              <Icon name="check" size={14} />
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container-low transition-colors"
              aria-label="Cancel"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
          {/* Validation error message */}
          {validationError && (
            <span
              id="branch-validation-error"
              className="text-[10px] text-error mt-0.5 pl-1"
              role="alert"
            >
              {validationError}
            </span>
          )}
        </div>
      </div>

      {/* Create Branch button (hidden when input is showing) */}
      {!showInput && (
        <GitActionButton
          icon="add_circle"
          label="Create Branch"
          isLoading={false}
          disabled={isOperating}
          onClick={handleOpen}
        />
      )}
    </div>
  );
}


// ── Sync Status Indicator ─────────────────────────────────────────────────

function SyncStatusIndicator({ status }: { status: "idle" | "syncing" | "error" }) {
  if (status === "syncing") {
    return (
      <div className="flex items-center gap-1" title="Syncing...">
        <Icon name="sync" size={14} className="text-primary animate-spin" />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex items-center gap-1" title="Sync error">
        <Icon name="error" size={14} className="text-error" />
      </div>
    );
  }

  // idle
  return (
    <div className="flex items-center gap-1" title="In sync">
      <Icon name="check_circle" size={14} className="text-tertiary" />
    </div>
  );
}

// ── Git Action Button ─────────────────────────────────────────────────────

interface GitActionButtonProps {
  icon: string;
  label: string;
  isLoading: boolean;
  disabled: boolean;
  onClick: () => void;
}

/**
 * A git action button with Inline_Button_Loader pattern:
 * when loading, the label is replaced by a spinner but the button
 * maintains its width via min-w.
 */
function GitActionButton({
  icon,
  label,
  isLoading,
  disabled,
  onClick,
}: GitActionButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      className={`
        flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-w-[90px]
        rounded-lg font-label text-xs font-medium transition-colors
        ${
          isLoading
            ? "bg-primary/10 text-primary border border-primary/20 cursor-wait"
            : disabled
              ? "text-on-surface-variant/40 cursor-not-allowed"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest"
        }
      `}
      aria-label={label}
    >
      {isLoading ? (
        <InlineButtonLoader />
      ) : (
        <>
          <Icon name={icon} size={14} />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

// ── Inline Button Loader ──────────────────────────────────────────────────

function InlineButtonLoader() {
  return (
    <svg
      className="animate-spin"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}
