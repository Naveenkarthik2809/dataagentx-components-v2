"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { WorkspaceDetailView } from "@/components/workspaces/workspace-detail-view";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";

export default function WorkspaceDetailPage() {
  const params = useParams<{ id: string }>();

  const workspaces = useWorkspaceSetupStore((s) => s.workspaces);
  const closeView = useWorkspaceSetupStore((s) => s.closeView);

  // Hydration guard for persist middleware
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

  const workspace = workspaces.find((w) => w.id === params.id);

  if (!workspace) {
    return (
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />
        <div className="flex flex-col items-center justify-center gap-4 py-16">
          <Icon name="folder_off" size={48} className="text-on-surface-variant" />
          <h1 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            Workspace not found
          </h1>
          <Link
            href="/projects"
            className="px-4 py-2 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-primary/90 transition-colors"
          >
            Back to Workspaces
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <WorkspaceDetailView workspace={workspace} onBack={() => window.history.back()} />
    </div>
  );
}
