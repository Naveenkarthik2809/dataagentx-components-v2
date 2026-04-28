"use client";

import { useEffect, useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { WorkspaceSetupForm } from "@/components/workspaces/workspace-setup-form";
import { WorkspaceCard } from "@/components/workspaces/workspace-card";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";

export default function ProjectsPage() {
  const workspaces = useWorkspaceSetupStore((s) => s.workspaces);
  const editingWorkspace = useWorkspaceSetupStore((s) => s.editingWorkspace);
  const showSetupForm = useWorkspaceSetupStore((s) => s.showSetupForm);
  const openSetupForm = useWorkspaceSetupStore((s) => s.openSetupForm);
  const closeSetupForm = useWorkspaceSetupStore((s) => s.closeSetupForm);
  const startEdit = useWorkspaceSetupStore((s) => s.startEdit);
  const cancelEdit = useWorkspaceSetupStore((s) => s.cancelEdit);

  // Always land on listing when navigating to this page
  useEffect(() => {
    closeSetupForm();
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

  // Always show listing page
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
              onEdit={() => startEdit(ws)}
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
    </div>
  );
}
