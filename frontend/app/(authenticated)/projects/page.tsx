"use client";

import { useEffect, useState, useCallback } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { WorkspaceSetupForm } from "@/components/workspaces/workspace-setup-form";
import { WorkspaceCard } from "@/components/workspaces/workspace-card";
import { WorkspaceDetailView } from "@/components/workspaces/workspace-detail-view";
import { useWorkspaceSetupStore, type Workspace } from "@/stores/workspace-store";

export default function ProjectsPage() {
  const workspaces = useWorkspaceSetupStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceSetupStore((s) => s.activeWorkspaceId);
  // Fall back to first workspace when no active workspace is explicitly set
  const effectiveActiveId = activeWorkspaceId ?? (workspaces.length > 0 ? workspaces[0].id : null);
  const editingWorkspace = useWorkspaceSetupStore((s) => s.editingWorkspace);
  const showSetupForm = useWorkspaceSetupStore((s) => s.showSetupForm);
  const viewingWorkspace = useWorkspaceSetupStore((s) => s.viewingWorkspace);
  const openSetupForm = useWorkspaceSetupStore((s) => s.openSetupForm);
  const closeSetupForm = useWorkspaceSetupStore((s) => s.closeSetupForm);
  const startEdit = useWorkspaceSetupStore((s) => s.startEdit);
  const cancelEdit = useWorkspaceSetupStore((s) => s.cancelEdit);
  const removeWorkspace = useWorkspaceSetupStore((s) => s.removeWorkspace);
  const viewWorkspace = useWorkspaceSetupStore((s) => s.viewWorkspace);
  const closeView = useWorkspaceSetupStore((s) => s.closeView);

  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);

  const handleDeleteConfirm = useCallback(() => {
    if (deleteTarget) {
      removeWorkspace(deleteTarget.id);
      setDeleteTarget(null);
    }
  }, [deleteTarget, removeWorkspace]);

  // Always land on listing when navigating to this page
  useEffect(() => {
    closeSetupForm();
    closeView();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Wait for Zustand persist rehydration before rendering
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useWorkspaceSetupStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });
    if (useWorkspaceSetupStore.persist.hasHydrated()) {
      setHydrated(true);
    }
    return unsub;
  }, []);

  if (!hydrated) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
          Loading…
        </p>
      </div>
    );
  }

  // Workspace detail view
  if (viewingWorkspace) {
    return (
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />
        <WorkspaceDetailView workspace={viewingWorkspace} onBack={closeView} />
      </div>
    );
  }

  // Editing or creating a new workspace
  if (showSetupForm) {
    return (
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />
        <WorkspaceSetupForm
          editingWorkspace={editingWorkspace}
          onCancel={editingWorkspace ? cancelEdit : closeSetupForm}
        />
      </div>
    );
  }

  // Listing page
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <header className="mb-12 max-w-5xl flex items-start justify-between">
        <div>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
            Workspaces
          </h1>
          <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
            Manage your configured workspaces, update settings, or create new ones.
          </p>
        </div>
        <button
          type="button"
          onClick={openSetupForm}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform shrink-0"
        >
          <Icon name="add" size={20} />
          New Workspace
        </button>
      </header>

      {workspaces.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-8">
          {workspaces.map((ws) => (
            <WorkspaceCard
              key={ws.id}
              workspace={ws}
              isActive={ws.id === effectiveActiveId}
              onEdit={() => startEdit(ws)}
              onDelete={() => setDeleteTarget(ws)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Icon name="folder_special" size={48} className="text-on-surface-variant/40 mb-4" />
          <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant mb-6">
            No workspaces yet. Create your first one to get started.
          </p>
          <button
            type="button"
            onClick={openSetupForm}
            className="flex items-center gap-2 bg-primary text-on-primary px-5 py-3 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="add" size={20} />
            Create Workspace
          </button>
        </div>
      )}

      <ConfirmationDialog
        open={!!deleteTarget}
        title="Delete Workspace"
        message={`Are you sure you want to permanently delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
