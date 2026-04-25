"use client";

import Link from "next/link";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { PermissionGate } from "@/components/ui/permission-gate";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { FeaturedModelCard } from "@/components/semantic-architect/featured-model-card";
import { ModelCardGrid } from "@/components/semantic-architect/model-card-grid";
import { ActivityFeed } from "@/components/semantic-architect/activity-feed";

export default function SemanticArchitectDashboardPage() {
  const featuredModel = useSemanticArchitectStore((s) => s.featuredModel);
  const models = useSemanticArchitectStore((s) => s.models);
  const activityFeed = useSemanticArchitectStore((s) => s.activityFeed);

  return (
    <PermissionGate resource="models.semantic" action="view">
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />

        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
              Data Model Management
            </h1>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
              Manage and deploy enterprise data schemas
            </p>
          </div>

          <PermissionGate resource="models.semantic" action="create">
            <Link
              href="/models/semantic/builder"
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
            >
              <Icon name="add" size={18} />
              Create New Model
            </Link>
          </PermissionGate>
        </div>

        <section className="mb-8">
          <FeaturedModelCard model={featuredModel} />
        </section>

        <section className="mb-8">
          <ModelCardGrid models={models} />
        </section>

        <section>
          <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
            Recent Activity
          </h2>
          <ActivityFeed entries={activityFeed} />
        </section>
      </div>
    </PermissionGate>
  );
}
