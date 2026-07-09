"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";
import { displayWorkspaceName } from "@/lib/utils/workspace-name";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { useWorkspaceMembersStore } from "@/stores/workspace-members-store";

interface WorkspaceSwitcherProps {
  className?: string;
}

export function WorkspaceSwitcher({ className = "" }: WorkspaceSwitcherProps) {
  const { workspaces, activeWorkspaceId, setActiveWorkspace } =
    useWorkspaceSetupStore();
  const [open, setOpen] = useState(false);

  const activeWorkspace = activeWorkspaceId
    ? workspaces.find((ws) => ws.id === activeWorkspaceId)
    : null;

  // Fall back to first workspace when no active workspace is set
  const displayedWorkspace = activeWorkspace ?? workspaces[0] ?? null;

  const handleSelect = (id: string) => {
    if (id === activeWorkspaceId) {
      setOpen(false);
      return;
    }

    // Persist the new active workspace before navigating.
    setActiveWorkspace(id);
    setOpen(false);

    // Reset all workspace-scoped in-memory stores so no stale data leaks.
    usePipelineBuilderStore.getState().closePipeline();
    usePipelinesStore.getState().reset();
    usePipelineProjectsStore.getState().reset();
    usePipelineExecutionStore.getState().reset();
    useSchemaDiscoveryStore.getState().reset();
    useWorkspaceMembersStore.getState().reset();

    // Hard-navigate to the dashboard. window.location forces a full browser
    // reload so every store, hook, and server fetch re-initialises from scratch
    // regardless of which page the user was on when they switched workspaces.
    window.location.href = "";
  };

  if (!displayedWorkspace) {
    return (
      <span
        className={`text-sm text-on-surface-variant ${className}`.trim()}
      >
        No workspaces
      </span>
    );
  }

  return (
    <div className={`relative ${className}`.trim()}>
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-on-surface hover:bg-surface-dim transition-colors"
        aria-label="Switch workspace"
        aria-expanded={open}
      >
        <span className="truncate max-w-[180px]">
          {displayWorkspaceName(displayedWorkspace.name)}
        </span>
        <Icon
          name={open ? "expand_less" : "expand_more"}
          size={18}
          className="text-on-surface-variant shrink-0"
        />
      </button>

      {open && (
        <>
          {/* Backdrop to close dropdown */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full mt-1 z-50 w-56 bg-surface-container border border-outline-variant rounded-lg shadow-card py-1">
            {workspaces.map((ws) => {
              const isSelected = ws.id === (activeWorkspaceId ?? workspaces[0]?.id);
              return (
                <button
                  key={ws.id}
                  onClick={() => handleSelect(ws.id)}
                  className={`flex items-center gap-2 w-full px-3 py-2 text-sm text-on-surface hover:bg-surface-dim transition-colors ${
                    isSelected ? "bg-surface-dim font-medium" : ""
                  }`}
                >
                  <Icon name="workspaces" size={18} className="shrink-0" />
                  <span className="truncate flex-1 text-left">{displayWorkspaceName(ws.name)}</span>
                  {isSelected && (
                    <Icon name="check" size={16} className="text-primary shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
